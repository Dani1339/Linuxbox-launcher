import { screen, type BrowserWindow } from 'electron';
import { readJson, writeJsonAtomic } from './persistence.js';

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized: boolean;
}

const MIN_WIDTH = 1100;
const MIN_HEIGHT = 700;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export async function loadWindowState(filePath: string): Promise<WindowState> {
  const display = screen.getPrimaryDisplay();
  const area = display.workArea;
  const fallback: WindowState = {
    width: clamp(1440, MIN_WIDTH, Math.max(MIN_WIDTH, area.width - 64)),
    height: clamp(920, MIN_HEIGHT, Math.max(MIN_HEIGHT, area.height - 56)),
    maximized: false
  };

  const saved = await readJson<Partial<WindowState>>(filePath);
  if (!saved) {
    return fallback;
  }

  const width = clamp(
    typeof saved.width === 'number' ? saved.width : fallback.width,
    MIN_WIDTH,
    Math.max(MIN_WIDTH, area.width)
  );
  const height = clamp(
    typeof saved.height === 'number' ? saved.height : fallback.height,
    MIN_HEIGHT,
    Math.max(MIN_HEIGHT, area.height)
  );

  let x = typeof saved.x === 'number' ? saved.x : undefined;
  let y = typeof saved.y === 'number' ? saved.y : undefined;
  if (x !== undefined && y !== undefined) {
    const visible = screen.getAllDisplays().some((candidate) => {
      const bounds = candidate.bounds;
      return (
        x! < bounds.x + bounds.width &&
        x! + width > bounds.x &&
        y! < bounds.y + bounds.height &&
        y! + height > bounds.y
      );
    });
    if (!visible) {
      x = undefined;
      y = undefined;
    }
  }

  return {
    width,
    height,
    x,
    y,
    maximized: saved.maximized === true
  };
}

export function trackWindowState(
  win: BrowserWindow,
  filePath: string
): () => void {
  let timer: NodeJS.Timeout | null = null;

  const save = async (): Promise<void> => {
    if (win.isDestroyed()) {
      return;
    }
    const maximized = win.isMaximized();
    const bounds = maximized ? win.getNormalBounds() : win.getBounds();
    await writeJsonAtomic(
      filePath,
      {
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        maximized
      } satisfies WindowState,
      0o600
    ).catch(() => undefined);
  };

  const schedule = (): void => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void save();
    }, 400);
  };

  win.on('resize', schedule);
  win.on('move', schedule);
  win.on('close', () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    void save();
  });

  return () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
