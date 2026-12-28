import React from 'react';
import { createRoot } from 'react-dom/client';
import { Gate } from './auth/Gate';
import './ui/style.css';
import './ui/shell.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><Gate /></React.StrictMode>);
