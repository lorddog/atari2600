/**
 * Atari 2600 Evolution - Ultimate Emulator
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
import { CPU } from './cpu.js';
import { Memory } from './memory.js';
import { TIA } from './tia.js';
import { RIOT } from './riot.js';

export class Emulator {
    constructor(canvas) {
        this.mem = new Memory();
        this.tia = new TIA(canvas);
        this.riot = new RIOT();
        this.cpu = new CPU(this.mem);

        this.mem.tia = this.tia;
        this.mem.riot = this.riot;

        this.running = false;
        this.frameRequest = null;

        this.p0_input = 0x0F; // Up, Down, Left, Right (4 bits, 0=pressed)
        this.p1_input = 0x0F;
        this.switches = 0xFF; // Console switches
    }

    loadROM(buffer) {
        this.mem.setROM(buffer);
        this.reset();
    }

    reset() {
        this.cpu.reset();
        // Set PC explicitly if ROM doesn't provide valid vector for now
        // This is generic, actual games rely on $FFFC
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.tia.initAudio();
        this.lastFrameTime = performance.now();
        this.loop();
    }

    stop() {
        this.running = false;
        if (this.frameRequest) cancelAnimationFrame(this.frameRequest);
    }

    loop() {
        if (!this.running) return;
        this.frameRequest = requestAnimationFrame(() => this.loop());

        const now = performance.now();
        // Limit to roughly 60 FPS (16.6ms per frame)
        if (now - this.lastFrameTime < 16) return;
        this.lastFrameTime = now;

        // Run until Tia says "frameComplete" (triggered by VSync edge)
        this.tia.frameComplete = false;
        const startCycles = this.cpu.totalCycles;
        const maxCycles = 76 * 312; // Failsafe (PAL max)

        while (!this.tia.frameComplete && (this.cpu.totalCycles - startCycles < maxCycles)) {
            if (this.tia.wsync) {
                this.tia.wsync = false;

                // If the instruction finished exactly at the scanline boundary (clock 0),
                // we're already at HBLANK and don't need to halt an extra scanline.
                if (this.tia.clock === 0) continue;

                // TIA is waiting for sync, advance exact clocks to the end of the scanline (clock 228)
                const clocksToHBlank = 228 - this.tia.clock;

                if (clocksToHBlank > 0) {
                    this.tia.stepClocks(clocksToHBlank); // Exactly reaches end of line without jitter

                    const cpuCyclesToHBlank = Math.ceil(clocksToHBlank / 3);
                    this.riot.step(cpuCyclesToHBlank);
                    this.cpu.totalCycles += cpuCyclesToHBlank;
                }
                continue;
            }

            const cycles = this.cpu.step();
            this.tia.step(cycles);
            this.riot.step(cycles);

            if (this.cpu.halted) break;
        }

        // Apply audio updates once per frame
        if (this.tia.updateAudioNodes) {
            this.tia.updateAudioNodes();
        }

        // Update inputs
        this.riot.setJoystick(this.p0_input, this.p1_input);
        this.riot.setSwitches(this.switches);

        this.frames = (this.frames || 0) + 1;
        if (this.frames % 60 === 0) {
            console.log(`[EMU DEBUG] Frames: ${this.frames}, totalCycles: ${this.cpu.totalCycles}, PCs: ${this.cpu.pc.toString(16)}`);
        }
    }

    setJoystick(p0_bits) {
        this.p0_input = p0_bits & 0x0F;
    }

    saveState() {
        return JSON.stringify({
            cpu: this.cpu.getState(),
            mem: this.mem.getState(),
            tia: this.tia.getState(),
            riot: this.riot.getState()
        });
    }

    loadState(json) {
        const state = JSON.parse(json);
        this.cpu.setState(state.cpu);
        this.mem.setState(state.mem);
        this.tia.setState(state.tia);
        this.riot.setState(state.riot);
    }
}
