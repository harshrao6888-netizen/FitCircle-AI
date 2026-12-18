import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { EnvError, getEnv } from './config/env';
import { configureAuth } from './services/auth';
import { SetupError } from './routes/SetupError';
import './index.css';

const root = createRoot(document.getElementById('root')!);

async function start() {
  try {
    configureAuth(getEnv());
  } catch (err) {
    if (err instanceof EnvError) {
      root.render(<SetupError issues={err.issues} />);
      return;
    }
    throw err;
  }
  // Load the app only after configuration succeeds.
  const { App } = await import('./App');
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
