import { renderScore } from './score.js';

renderScore().then(([left, right]) => self.postMessage({ left, right }, [left.buffer, right.buffer]));
