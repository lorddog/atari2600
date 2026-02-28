/**
 * Atari 2600 Evolution - Ultimate Emulator
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
import { Emulator } from './emulator.js';

document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('atari-screen');
    const emu = new Emulator(canvas);
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('rom-upload');
    const gameLabel = document.getElementById('current-game');
    const fpsDisplay = document.getElementById('fps-display');
    const cpuDisplay = document.getElementById('cpu-load');

    // i18n
    const translations = {
        en: {
            "subtitle": "EVOLUTION",
            "drop-message": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg><p>Drop ROM file here or click</p>`,
            "game-menu": "GAME LOAD MENU",
            "select-game": "-- Select Game... --",
            "sys-switches": "SYSTEM SWITCHES",
            "label-color": "BW / COLOR",
            "label-diff-p0": "DIFFICULTY P0",
            "label-zoom": "ZOOM",
            "label-scanlines": "CRT SCANLINES",
            "sys-saves": "SAVE STATES",
            "sys-controls": "CONTROLS",
            "ctrl-joy": "<span>Arrows / WASD</span> Joystick",
            "ctrl-fire": "<span>Space / Ctrl</span> Fire",
            "ctrl-paddle": "<span>Mouse</span> Paddle",
            "no-game": "No game loaded"
        },
        de: {
            "subtitle": "EVOLUTION",
            "drop-message": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg><p>ROM Datei hier ablegen oder klicken</p>`,
            "game-menu": "SPIEL LADE-MENÜ",
            "select-game": "-- Spiel wählen... --",
            "sys-switches": "SYSTEM SCHALTER",
            "label-color": "S/W / FARBE",
            "label-diff-p0": "SCHWIERIGKEIT P0",
            "label-zoom": "ZOOM",
            "label-scanlines": "CRT SCANLINES",
            "sys-saves": "SPEICHERSTÄNDE",
            "sys-controls": "STEUERUNG",
            "ctrl-joy": "<span>Pfeile / WASD</span> Joystick",
            "ctrl-fire": "<span>Leertaste / Strg</span> Feuer",
            "ctrl-paddle": "<span>Maus</span> Paddle",
            "no-game": "Kein Spiel geladen"
        }
    };

    function setLanguage(lang) {
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (translations[lang] && translations[lang][key] !== undefined) {
                el.innerHTML = translations[lang][key];
            }
        });

        // Ensure "No game loaded" changes if the emulator hasn't started
        if (!emu.running) {
            gameLabel.textContent = translations[lang]["no-game"];
        }
    }

    const langSelector = document.getElementById('lang-selector');
    if (langSelector) {
        langSelector.addEventListener('change', (e) => setLanguage(e.target.value));
        setLanguage('en');
    }

    // UI Controls
    const btnReset = document.getElementById('btn-reset');
    const btnSelect = document.getElementById('btn-select');
    const swColor = document.getElementById('sw-color');
    const swDiffP0 = document.getElementById('sw-diff-p0');
    const zoomSlider = document.getElementById('zoom-slider');
    const screenContainer = document.querySelector('.screen-container');

    // Zoom Handling
    if (zoomSlider && screenContainer) {
        screenContainer.style.setProperty('--zoom-level', zoomSlider.value);
        zoomSlider.addEventListener('input', (e) => {
            screenContainer.style.setProperty('--zoom-level', e.target.value);
        });
    }

    // CRT Scanlines Handling
    const swScanlines = document.getElementById('sw-scanlines');
    const scanlinesDiv = document.querySelector('.scanlines');
    const crtGlowDiv = document.querySelector('.crt-glow');
    if (swScanlines && scanlinesDiv && crtGlowDiv) {
        swScanlines.addEventListener('change', (e) => {
            const displayStr = e.target.checked ? 'block' : 'none';
            scanlinesDiv.style.display = displayStr;
            crtGlowDiv.style.display = displayStr;
        });
    }

    // Volume Slider Handling
    const volSlider = document.getElementById('vol-slider');
    if (volSlider) {
        volSlider.addEventListener('input', (e) => {
            if (emu.tia) {
                emu.tia.setVolume(parseInt(e.target.value, 10));
            }
        });
    }

    // Drag & Drop
    dropZone.addEventListener('click', () => fileInput.click());

    window.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.remove('hidden');
        dropZone.style.borderColor = 'var(--accent-primary)';
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.style.borderColor = '';
        if (emu.running) dropZone.classList.add('hidden');
    });

    window.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '';
        const file = e.dataTransfer?.files[0];
        if (file) loadFile(file);
        else if (emu.running) dropZone.classList.add('hidden');
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) loadFile(file);
    });

    const gameSelector = document.getElementById('game-selector');
    if (gameSelector) {
        gameSelector.addEventListener('change', (e) => {
            const url = e.target.value;
            if (!url) return;

            fetch(url)
                .then(response => response.arrayBuffer())
                .then(buffer => {
                    emu.loadROM(buffer);
                    updateInputs();
                    emu.start();
                    gameLabel.textContent = gameSelector.options[gameSelector.selectedIndex].text.toUpperCase();
                    dropZone.classList.add('hidden');
                }).catch(err => console.error("Error loading ROM:", err));
        });
    }

    function loadFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            emu.loadROM(e.target.result);
            updateInputs();
            emu.start();
            gameLabel.textContent = file.name.toUpperCase();
            dropZone.classList.add('hidden');
        };
        reader.readAsArrayBuffer(file);
    }

    // Input Handling
    const keys = {};
    window.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        updateInputs();
    });
    window.addEventListener('keyup', (e) => {
        keys[e.code] = false;
        updateInputs();
    });

    // Mouse to Paddle mapping
    window.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        emu.tia.p0_paddle = Math.max(0, Math.min(255, Math.round(x * 255)));
    });

    function updateInputs() {
        if (emu.tia.audioCtx && emu.tia.audioCtx.state === 'suspended') {
            emu.tia.audioCtx.resume().catch(() => { });
        }

        let p0 = 0x0F; // Up, Down, Left, Right (bits 0,1,2,3) - 0 is pressed
        if (keys['ArrowUp'] || keys['KeyW']) p0 &= ~0x01;
        if (keys['ArrowDown'] || keys['KeyS']) p0 &= ~0x02;
        if (keys['ArrowLeft'] || keys['KeyA']) p0 &= ~0x04;
        if (keys['ArrowRight'] || keys['KeyD']) p0 &= ~0x08;

        emu.p0_input = p0;
        emu.tia.p0_fire = keys['Space'] || keys['ControlLeft'] || keys['ControlRight'];

        // Switches
        let sw = 0xFF;
        if (btnReset.classList.contains('active')) sw &= ~0x01;
        if (btnSelect.classList.contains('active')) sw &= ~0x02;
        if (!swColor.checked) sw &= ~0x08;
        if (swDiffP0.checked) sw &= ~0x40; // Difficulty A (Hard)
        else sw |= 0x40; // Difficulty B (Easy)

        emu.switches = sw;
    }

    // Console buttons (momentary)
    btnReset.addEventListener('mousedown', () => {
        btnReset.classList.add('active');
        updateInputs();
    });
    window.addEventListener('mouseup', () => {
        btnReset.classList.remove('active');
        btnSelect.classList.remove('active');
        updateInputs();
    });
    btnSelect.addEventListener('mousedown', () => {
        btnSelect.classList.add('active');
        updateInputs();
    });

    // Save States
    document.querySelectorAll('.state-slot').forEach(slot => {
        const slotId = slot.dataset.slot;
        const btnSave = slot.querySelector('.btn-save');
        const btnLoad = slot.querySelector('.btn-load');
        const preview = slot.querySelector('.slot-preview');

        btnSave.addEventListener('click', (e) => {
            e.stopPropagation();
            const state = emu.saveState();
            localStorage.setItem(`atari_state_${slotId}`, state);
            preview.textContent = "SAVED";
            setTimeout(() => preview.textContent = slotId, 1000);
        });

        btnLoad.addEventListener('click', (e) => {
            e.stopPropagation();
            const state = localStorage.getItem(`atari_state_${slotId}`);
            if (state) {
                emu.loadState(state);
                preview.textContent = "LOADED";
                setTimeout(() => preview.textContent = slotId, 1000);
            }
        });
    });

    setInterval(() => {
        if (emu.running) {
            cpuDisplay.textContent = `CPU: ${Math.round(emu.cpu.totalCycles / 1000000)}M`;
            // Poll gamepads continuously 
            pollGamepads();
        }
    }, 16); // ~60fps polling for gamepad inputs

    function pollGamepads() {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        const gp = gamepads[0];
        if (!gp) return;

        let p0 = 0x0F;
        let fire = false;

        // Stick (Axes 0 and 1) and D-Pad (Buttons 12-15)
        if (gp.axes[1] < -0.5 || (gp.buttons[12] && gp.buttons[12].pressed)) p0 &= ~0x01; // Up
        if (gp.axes[1] > 0.5 || (gp.buttons[13] && gp.buttons[13].pressed)) p0 &= ~0x02; // Down
        if (gp.axes[0] < -0.5 || (gp.buttons[14] && gp.buttons[14].pressed)) p0 &= ~0x04; // Left
        if (gp.axes[0] > 0.5 || (gp.buttons[15] && gp.buttons[15].pressed)) p0 &= ~0x08; // Right

        // Primary Buttons (A/B/X/Y usually 0-3)
        if ((gp.buttons[0] && gp.buttons[0].pressed) || (gp.buttons[1] && gp.buttons[1].pressed)) {
            fire = true;
        }

        // Only override if gamepad is doing something, else keep keyboard state
        if (p0 !== 0x0F || fire) {
            emu.p0_input = p0;
            emu.tia.p0_fire = fire;
        } else {
            // Restore keyboard state if gamepad is idle
            updateInputs();
        }
    }

    setInterval(() => {
        if (emu.running) {
            cpuDisplay.textContent = `CPU: ${Math.round(emu.cpu.totalCycles / 1000000)}M`;
        }
    }, 1000);

    // Auto-load for debugging
    fetch("Roms/Pitfall! - Pitfall Harry's Jungle Adventure (USA).a26")
        .then(response => response.arrayBuffer())
        .then(buffer => {
            emu.loadROM(buffer);
            updateInputs();
            emu.start();
            gameLabel.textContent = "PITFALL! (AUTO)";
            dropZone.classList.add('hidden');
        }).catch(() => console.log("Auto-load skipped"));
});
