import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { createDriveService } from '@/services/createDriveService';
import '@/styles/index.css';

const root = document.getElementById('root');
if (root === null) throw new Error('Thiếu phần tử #root');

const service = await createDriveService();
createRoot(root).render(<StrictMode><App service={service} /></StrictMode>);
