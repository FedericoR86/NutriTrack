import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { applicaTema, temaSalvato } from './lib/tema';

applicaTema(temaSalvato());

const target = document.getElementById('app');
if (!target) throw new Error('Elemento #app non trovato in index.html');

export default mount(App, { target });
