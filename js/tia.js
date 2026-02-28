/**
 * Atari 2600 Evolution - Ultimate Emulator
 * TIA (Television Interface Adaptor)
 * Handles video generation and audio.
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
export class TIA {
    constructor(canvas) {
        this.ctx = canvas.getContext('2d');
        this.imageData = this.ctx.createImageData(160, 220);
        this.buffer = new Uint32Array(this.imageData.data.buffer);

        this.palette = this.createPalette();

        // Screen state
        this.scanline = 0;
        this.clock = 0;

        // Registers
        this.vblank = 0;
        this.vsync = 0;
        this.colubk = 0;
        this.colupf = 0;
        this.colup0 = 0;
        this.colup1 = 0;

        this.pf0 = 0; this.pf1 = 0; this.pf2 = 0;
        this.ctrlpf = 0;

        // Objects (simplified state)
        this.p0_pos = 0; this.grp0 = 0; this.old_grp0 = 0;
        this.p1_pos = 0; this.grp1 = 0; this.old_grp1 = 0;
        this.m0_pos = 0; this.m1_pos = 0;
        this.bl_pos = 0;

        // Settings
        this.refp0 = 0; this.refp1 = 0;
        this.vdelp0 = 0; this.vdelp1 = 0;

        // Collisions
        this.cxm0p = 0; this.cxm1p = 0;
        this.cxp0fb = 0; this.cxp1fb = 0;
        this.cxm0fb = 0; this.cxm1fb = 0;
        this.cxblpf = 0; this.cxppmm = 0;

        // Motion registers
        this.hmp0 = 0; this.hmp1 = 0;
        this.hmm0 = 0; this.hmm1 = 0;
        this.hmbl = 0;

        // Paddle/Analog inputs
        this.p0_paddle = 0; // 0-255
        this.p1_paddle = 0;
        this.p0_fire = false;
        this.p1_fire = false;

        this.writeBuffer = [];

        this.wsync = false;
        this.frameComplete = false;
        this.lastFrameTime = 0;
    }

    createPalette() {
        const pal = new Uint32Array(128);
        const hex = [
            "#000000", "#444444", "#6c6c6c", "#909090", "#b0b0b0", "#cccccc", "#e4e4e4", "#ffffff",
            "#404400", "#64680c", "#848c24", "#a0ac3c", "#b8c454", "#d0dc6c", "#e8f084", "#ffffa0",
            "#6c2c00", "#904810", "#b06420", "#cc8030", "#e49c40", "#f8b850", "#ffcc6c", "#ffe090",
            "#781800", "#a03408", "#c45014", "#e06c24", "#f88834", "#ffac40", "#ffc454", "#ffe078",
            "#780000", "#a4101c", "#c82438", "#e43c58", "#f85878", "#ff7494", "#ff90ac", "#ffacc4",
            "#600048", "#881074", "#a82098", "#c430b8", "#dc40d4", "#f850f0", "#ff70ff", "#ff90ff",
            "#3c006c", "#5c1098", "#7c20b8", "#9830dc", "#b440f8", "#d050ff", "#e870ff", "#ff90ff",
            "#1c0078", "#3410a4", "#5024c8", "#6c3ce4", "#8858f8", "#a474ff", "#c090ff", "#d8acff",
            "#000088", "#1418ac", "#2c34c8", "#4450e4", "#5c6cf8", "#7488ff", "#90a4ff", "#acbcff",
            "#002078", "#083ca4", "#1458c8", "#2474e4", "#3490f8", "#48acff", "#5cc4ff", "#70dcff",
            "#003c5c", "#085c7c", "#147c98", "#249cb4", "#34b8d0", "#48d4e8", "#5cecf8", "#70ffff",
            "#004438", "#08684c", "#148860", "#24a474", "#34c088", "#48dc9c", "#5cf0b0", "#70ffc4",
            "#004c00", "#0c740c", "#189818", "#28b828", "#38d838", "#4cf84c", "#60ff60", "#78ff78",
            "#144000", "#28600c", "#3c8018", "#50a024", "#64c030", "#78e03c", "#8cf04c", "#a0ff60",
            "#303800", "#505c0c", "#708018", "#8ca424", "#a8c430", "#c4e43c", "#e0f84c", "#f8ff60",
            "#482c00", "#6c4c0c", "#906c18", "#b48c24", "#d8ac30", "#f8cc3c", "#ffec4c", "#ffff60"
        ];
        hex.forEach((color, i) => {
            const r = parseInt(color.slice(1, 3), 16);
            const g = parseInt(color.slice(3, 5), 16);
            const b = parseInt(color.slice(5, 7), 16);
            pal[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
        });
        return pal;
    }

    step(cpuCycles) {
        this.stepClocks(cpuCycles * 3);
    }

    stepClocks(tiaCycles) {
        for (let i = 0; i < tiaCycles; i++) {
            this.clock++;

            // Handle visible area (68 clocks hblank)
            // 160 pixels wide
            if (this.clock > 68 && this.clock <= 228) {
                const x = this.clock - 69;
                const y = this.scanline - 34; // Adjusted for better vertical alignment

                if (y >= 0 && y < 220) {
                    this.renderPixel(x, y);
                }
            }

            if (this.clock >= 228) {
                this.clock = 0;
                this.scanline++;
                this.wsync = false;
                this.hmove_blank = false;

                // Failsafe: if we reach excessive lines, reset anyway
                if (this.scanline >= 310) {
                    this.scanline = 0;
                    this.frameComplete = true;
                    this.finishFrame();
                }
            }
        }
        this.flushWrites();
    }

    flushWrites() {
        for (let i = 0; i < this.writeBuffer.length; i++) {
            this.executeWrite(this.writeBuffer[i].addr, this.writeBuffer[i].val);
        }
        this.writeBuffer.length = 0;
    }

    renderPixel(x, y) {
        if (this.vblank & 0x02) {
            this.buffer[y * 160 + x] = 0xFF000000;
            return;
        }

        const pfX = Math.floor(x / 4);
        let lookupX = pfX;
        if (lookupX >= 20) {
            lookupX -= 20;
            if (this.ctrlpf & 1) lookupX = 19 - lookupX;
        }

        let pfPixel = 0;
        if (lookupX < 4) pfPixel = (this.pf0 >> (lookupX + 4)) & 1;
        else if (lookupX < 12) pfPixel = (this.pf1 >> (7 - (lookupX - 4))) & 1;
        else if (lookupX < 20) pfPixel = (this.pf2 >> (lookupX - 12)) & 1;

        const hasPF = !!pfPixel;
        const g0 = (this.vdelp0 & 1) ? this.old_grp0 : this.grp0;
        const hasP0 = this.checkPlayer(x, this.p0_pos, g0, this.nusiz0, this.refp0);

        const g1 = (this.vdelp1 & 1) ? this.old_grp1 : this.grp1;
        const hasP1 = this.checkPlayer(x, this.p1_pos, g1, this.nusiz1, this.refp1);

        const m0Width = 1 << ((this.nusiz0 >> 4) & 3);
        const m1Width = 1 << ((this.nusiz1 >> 4) & 3);
        const blWidth = 1 << ((this.ctrlpf >> 4) & 3);

        if (this.resmp0_active) this.m0_pos = this.wrapPos(this.p0_pos + 4);
        if (this.resmp1_active) this.m1_pos = this.wrapPos(this.p1_pos + 4);

        const hasM0 = this.checkMissile(x, this.m0_pos, this.enam0, this.nusiz0, !this.resmp0_active, m0Width);
        const hasM1 = this.checkMissile(x, this.m1_pos, this.enam1, this.nusiz1, !this.resmp1_active, m1Width);
        const hasBL = (this.enabl & 0x02) && x >= (this.bl_pos - 68) && x < (this.bl_pos - 68) + blWidth;

        // Update collisions
        if (hasM0 && hasP1) this.cxm0p |= 0x80;
        if (hasM0 && hasP0) this.cxm0p |= 0x40;
        if (hasM1 && hasP0) this.cxm1p |= 0x80;
        if (hasM1 && hasP1) this.cxm1p |= 0x40;
        if (hasP0 && hasPF) this.cxp0fb |= 0x80;
        if (hasP0 && hasBL) this.cxp0fb |= 0x40;
        if (hasP1 && hasPF) this.cxp1fb |= 0x80;
        if (hasP1 && hasBL) this.cxp1fb |= 0x40;
        if (hasM0 && hasPF) this.cxm0fb |= 0x80;
        if (hasM0 && hasBL) this.cxm0fb |= 0x40;
        if (hasM1 && hasPF) this.cxm1fb |= 0x80;
        if (hasM1 && hasBL) this.cxm1fb |= 0x40;
        if (hasBL && hasPF) this.cxblpf |= 0x80;
        if (hasP0 && hasP1) this.cxppmm |= 0x80;
        if (hasM0 && hasM1) this.cxppmm |= 0x40;

        let color = this.colubk;
        const priority = this.ctrlpf & 0x04; // Playfield priority

        if (priority) {
            if (hasPF) color = (this.ctrlpf & 2) ? ((x < 80) ? this.colup0 : this.colup1) : this.colupf;
            else if (hasBL) color = this.colupf;
            else if (hasP0) color = this.colup0;
            else if (hasM0) color = this.colup0;
            else if (hasP1) color = this.colup1;
            else if (hasM1) color = this.colup1;
        } else {
            if (hasP0) color = this.colup0;
            else if (hasM0) color = this.colup0;
            else if (hasP1) color = this.colup1;
            else if (hasM1) color = this.colup1;
            else if (hasPF) color = (this.ctrlpf & 2) ? ((x < 80) ? this.colup0 : this.colup1) : this.colupf;
            else if (hasBL) color = this.colupf;
        }

        this.buffer[y * 160 + x] = this.palette[color >> 1];
    }

    checkMissile(x, pos, enam, nusiz, active, width) {
        if (!active || !(enam & 0x02)) return false;

        const numObj = nusiz & 0x07;
        let copies = 1;
        let spacing = 0;

        switch (numObj) {
            case 1: copies = 2; spacing = 16; break;
            case 2: copies = 2; spacing = 32; break;
            case 3: copies = 3; spacing = 16; break;
            case 4: copies = 2; spacing = 64; break;
            case 6: copies = 3; spacing = 32; break;
        }

        for (let i = 0; i < copies; i++) {
            let px = x - (pos - 68 + (i * spacing));
            if (px >= 0 && px < width) return true;
        }
        return false;
    }

    checkPlayer(x, pos, grp, nusiz, refp) {
        if (grp === 0) return false;
        const numObj = nusiz & 0x07;
        let scale = 1;
        let copies = 1;
        let spacing = 0;

        switch (numObj) {
            case 1: copies = 2; spacing = 16; break;
            case 2: copies = 2; spacing = 32; break;
            case 3: copies = 3; spacing = 16; break;
            case 4: copies = 2; spacing = 64; break;
            case 5: scale = 2; break;
            case 6: copies = 3; spacing = 32; break;
            case 7: scale = 4; break;
        }

        for (let i = 0; i < copies; i++) {
            let px = x - (pos - 68 + (i * spacing));
            if (px >= 0 && px < 8 * scale) {
                let bit = Math.floor(px / scale);
                if (refp & 0x08) bit = bit; // reflected
                else bit = 7 - bit; // normal is MSB first
                if ((grp >> bit) & 1) return true;
            }
        }
        return false;
    }

    finishFrame() {
        this.ctx.putImageData(this.imageData, 0, 0);
        this.buffer.fill(0xFF000000); // Clear for next frame
    }

    read(addr) {
        switch (addr) {
            case 0x00: return this.cxm0p;
            case 0x01: return this.cxm1p;
            case 0x02: return this.cxp0fb;
            case 0x03: return this.cxp1fb;
            case 0x04: return this.cxm0fb;
            case 0x05: return this.cxm1fb;
            case 0x06: return this.cxblpf;
            case 0x07: return this.cxppmm;
            case 0x08: return (this.scanline < this.p0_paddle) ? 0x80 : 0x00; // INPT0
            case 0x09: return (this.scanline < this.p1_paddle) ? 0x80 : 0x00; // INPT1
            case 0x0C: return this.p0_fire ? 0x00 : 0x80; // INPT4
            case 0x0D: return this.p1_fire ? 0x00 : 0x80; // INPT5
        }
        return 0;
    }

    write(addr, val) {
        this.writeBuffer.push({ addr, val });
    }

    executeWrite(addr, val) {
        switch (addr) {
            case 0x00: // VSYNC
                // Falling edge of VSync pulse signals the start of the frame (line 0)
                if (!(val & 0x02) && (this.vsync & 0x02)) {
                    this.scanline = 0;
                    this.frameComplete = true;
                    this.finishFrame();
                }
                this.vsync = val;
                break;
            case 0x01: this.vblank = val; break;
            case 0x02: this.wsync = true; break;
            case 0x04: this.nusiz0 = val; break;
            case 0x05: this.nusiz1 = val; break;
            case 0x06: this.colup0 = val; break;
            case 0x07: this.colup1 = val; break;
            case 0x08: this.colupf = val; break;
            case 0x09: this.colubk = val; break;
            case 0x0A: this.ctrlpf = val; break;
            case 0x0B: this.refp0 = val; break;
            case 0x0C: this.refp1 = val; break;
            case 0x0D: this.pf0 = val; break;
            case 0x0E: this.pf1 = val; break;
            case 0x0F: this.pf2 = val; break;
            // Positioning (hardware delay is ~5 clocks after the write cycle finishes)
            case 0x10: this.p0_pos = this.wrapPos(this.clock + 5); break; // RESP0
            case 0x11: this.p1_pos = this.wrapPos(this.clock + 5); break; // RESP1
            case 0x12: this.m0_pos = this.wrapPos(this.clock + 5); break; // RESM0
            case 0x13: this.m1_pos = this.wrapPos(this.clock + 5); break; // RESM1
            case 0x14: this.bl_pos = this.wrapPos(this.clock + 5); break; // RESBL

            case 0x1B: this.grp0 = val; this.old_grp1 = this.grp1; break; // GRP0
            case 0x1C: this.grp1 = val; this.old_grp0 = this.grp0; break; // GRP1
            case 0x1D: this.enam0 = val; break; // ENAM0
            case 0x1E: this.enam1 = val; break; // ENAM1
            case 0x1F: this.enabl = val; break; // ENABL

            case 0x20: this.hmp0 = val; break; // HMP0
            case 0x21: this.hmp1 = val; break; // HMP1
            case 0x22: this.hmm0 = val; break; // HMM0
            case 0x23: this.hmm1 = val; break; // HMM1
            case 0x24: this.hmbl = val; break; // HMBL
            case 0x25: this.vdelp0 = val; break; // VDELP0
            case 0x26: this.vdelp1 = val; break; // VDELP1
            case 0x28: this.resmp0_active = (val & 0x02) !== 0; break; // RESMP0
            case 0x29: this.resmp1_active = (val & 0x02) !== 0; break; // RESMP1
            case 0x2A: this.applyHMove(); break; // HMOVE
            case 0x2B: this.hmp0 = this.hmp1 = this.hmm0 = this.hmm1 = this.hmbl = 0; break; // HMCLR
            case 0x2C: // CXCLR
                this.cxm0p = this.cxm1p = this.cxp0fb = this.cxp1fb = 0;
                this.cxm0fb = this.cxm1fb = this.cxblpf = this.cxppmm = 0;
                break;

            // Audio P0
            case 0x15: this.audioWrite(0, 0, val); break; // AUDC0
            case 0x17: this.audioWrite(0, 1, val); break; // AUDF0
            case 0x19: this.audioWrite(0, 2, val); break; // AUDV0
            // Audio P1
            case 0x16: this.audioWrite(1, 0, val); break; // AUDC1
            case 0x18: this.audioWrite(1, 1, val); break; // AUDF1
            case 0x1A: this.audioWrite(1, 2, val); break; // AUDV1
        }
    }

    getState() {
        return {
            scanline: this.scanline, clock: this.clock,
            vblank: this.vblank, vsync: this.vsync,
            colubk: this.colubk, colupf: this.colupf,
            pf0: this.pf0, pf1: this.pf1, pf2: this.pf2,
            p0_paddle: this.p0_paddle, p1_paddle: this.p1_paddle
        };
    }

    setState(state) {
        Object.assign(this, state);
    }

    audioWrite(chan, reg, val) {
        const c = this.channels[chan];
        let updated = false;
        if (reg === 0) { // AUDC
            c.ctrl = val;
            updated = true;
        } else if (reg === 1) { // AUDF
            c.freq = val;
            updated = true;
        } else if (reg === 2) { // AUDV
            c.vol = val & 0x0F;
            updated = true;
        }

        if (updated) {
            // Decouple the WebAudio node queue from rapid DAC updates to prevent browser crashing
            this.channels[chan].dirty = true;
        }
    }

    updateAudioNodes() {
        if (!this.channels) return;
        for (let i = 0; i < 2; i++) {
            if (this.channels[i].dirty) {
                this.updateAudioNode(i);
                this.channels[i].dirty = false;
            }
        }
    }

    updateAudioNode(chan) {
        if (!this.audioCtx) return;
        const c = this.channels[chan];

        if (!c.osc) {
            c.osc = this.audioCtx.createOscillator();
            c.gain = this.audioCtx.createGain();
            c.osc.connect(c.gain);
            c.gain.connect(this.masterVolume);
            c.osc.start();
        }

        const baseFreq = 31440;
        // WebAudio Oscillators throw warnings and clamp internally if forced above the 
        // Nyquist limit of the hardware (typically 22.05kHz), dropping frames via console span warnings. 
        // Clamp to 22,000 to prevent Web Audio IPC crashes.
        const targetFreq = Math.min(22000, baseFreq / (c.freq + 1));

        if (c.osc.frequency.value !== targetFreq) {
            c.osc.frequency.setValueAtTime(targetFreq, this.audioCtx.currentTime);
        }

        if (c.vol === 0 || c.ctrl === 0) {
            c.gain.gain.setValueAtTime(0, this.audioCtx.currentTime);
        } else {
            // Simplified waveform Selection
            c.osc.type = (c.ctrl === 1 || c.ctrl === 6 || c.ctrl === 11) ? 'square' : 'sawtooth';
            c.gain.gain.setValueAtTime((c.vol / 15) * 0.05, this.audioCtx.currentTime);
        }
    }

    getDisplacement(val) {
        let d = (val >> 4) & 0x0F;
        return (d >= 8) ? (d - 16) : d;
    }

    applyHMove() {
        this.hmove_blank = true;
        this.p0_pos = this.wrapPos(this.p0_pos - this.getDisplacement(this.hmp0));
        this.p1_pos = this.wrapPos(this.p1_pos - this.getDisplacement(this.hmp1));
        this.m0_pos = this.wrapPos(this.m0_pos - this.getDisplacement(this.hmm0));
        this.m1_pos = this.wrapPos(this.m1_pos - this.getDisplacement(this.hmm1));
        this.bl_pos = this.wrapPos(this.bl_pos - this.getDisplacement(this.hmbl));
    }

    wrapPos(p) {
        p = p % 228;
        if (p < 0) p += 228;
        return p;
    }

    initAudio() {
        if (this.audioCtx) return;
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterVolume = this.audioCtx.createGain();
        this.masterVolume.connect(this.audioCtx.destination);

        // Use pre-set volume if it exists, otherwise default to 50
        const vol = this.currentVolume !== undefined ? this.currentVolume : 50;
        this.masterVolume.gain.value = vol / 100;

        this.channels = [
            { freq: 0, vol: 0, ctrl: 0, osc: null, gain: null },
            { freq: 0, vol: 0, ctrl: 0, osc: null, gain: null }
        ];
    }

    setVolume(pct) {
        this.currentVolume = pct;
        if (this.masterVolume) {
            this.masterVolume.gain.value = Math.max(0, Math.min(1, pct / 100));
        }
    }
}
