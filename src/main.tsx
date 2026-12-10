import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerPwaServiceWorkerAsync } from './web/services/pwaOfflineService';

void registerPwaServiceWorkerAsync();

createRoot(document.getElementById('root')!).render(<App />);
