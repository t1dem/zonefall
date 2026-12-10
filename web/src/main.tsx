import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';

// Mono text (records, Cypher) first shows with the results; fetch its font now so it does not swap in then.
document.fonts.load('1em "Geist Mono Variable"');

createRoot(document.getElementById('root')!).render(<App />);
