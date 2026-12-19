-- V14：操作留痕宽度与常规面板对齐（span 1，之前默认占 2 格）

UPDATE panels SET w = 1 WHERE type = 'actlog';
