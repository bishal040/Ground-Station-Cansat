/**
 * Web Serial API service for ESP32 ESP-NOW Ground Station USB transceiver.
 */

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

export class SerialLinkService {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private keepReading = false;
  private buffer = '';

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  get isConnected(): boolean {
    return this.port !== null;
  }

  async connect(
    baudRate: number,
    onLine: (line: string) => void,
    onDisconnect: (reason?: string) => void
  ): Promise<void> {
    if (!SerialLinkService.isSupported()) {
      throw new Error('Web Serial API is not supported in this browser. Use Chrome or Edge.');
    }

    const nav = navigator as unknown as {
      serial: { requestPort: () => Promise<SerialPortLike> };
    };
    const port = await nav.serial.requestPort();
    await port.open({ baudRate });
    this.port = port;
    this.keepReading = true;

    if (port.writable) {
      this.writer = port.writable.getWriter();
    }

    if (port.readable) {
      const decoder = new TextDecoderStream();
      const readableClosed = port.readable.pipeTo(
        decoder.writable as unknown as WritableStream<Uint8Array>
      );
      const reader = decoder.readable.getReader();
      this.reader = reader;

      (async () => {
        try {
          while (this.keepReading) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              this.buffer += value;
              const lines = this.buffer.split(/\r\n|\r|\n/);
              this.buffer = lines.pop() ?? '';
              for (const line of lines) {
                if (line.trim()) onLine(line);
              }
            }
          }
        } catch (err) {
          onDisconnect(err instanceof Error ? err.message : 'Serial read error');
        } finally {
          try {
            reader.releaseLock();
          } catch {
            // ignore
          }
          try {
            await readableClosed;
          } catch {
            // ignore
          }
        }
      })();
    }
  }

  async sendCommand(cmd: string): Promise<void> {
    if (!this.writer) {
      throw new Error('Serial port is not connected');
    }
    const encoder = new TextEncoder();
    const payload = encoder.encode(`${cmd.trim()}\r`);
    await this.writer.write(payload);
  }

  async disconnect(): Promise<void> {
    this.keepReading = false;
    try {
      await this.reader?.cancel();
    } catch {
      // ignore
    }
    try {
      this.writer?.releaseLock();
    } catch {
      // ignore
    }
    try {
      await this.port?.close();
    } catch {
      // ignore
    }
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.buffer = '';
  }
}
