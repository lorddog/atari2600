/**
 * Atari 2600 Evolution - Ultimate Emulator
 * MOS 6532 RIOT (RAM, I/O, Timer)
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
export class RIOT {
    constructor() {
        // Timer
        this.timer = Math.floor(Math.random() * 256);
        this.timerInterval = 1024; // Power-on hardware default
        this.timerCycleCounter = 0;
        this.timerIntFlag = 0;

        // I/O Ports
        this.portA = 0xFF; // Joysticks (Bits: P0 RLDU, P1 RLDU) - 0 is active
        this.portB = 0xFF; // Console switches
        this.ddrA = 0;
        this.ddrB = 0;
    }

    step(cycles) {
        // Update Timer
        this.timerCycleCounter += cycles;
        while (this.timerCycleCounter >= this.timerInterval) {
            this.timerCycleCounter -= this.timerInterval;
            if (this.timer > 0) {
                this.timer--;
            } else {
                // Timer underflow: drops to -1 (0xFF) and starts counting every cycle
                this.timer = 0xFF;
                this.timerInterval = 1;
                this.timerIntFlag = 0x80;
            }
        }
    }

    read(addr) {
        switch (addr) {
            case 0x00: return this.portA;
            case 0x01: return this.ddrA;
            case 0x02: return this.portB;
            case 0x03: return this.ddrB;
            case 0x04: // Read Timer
            case 0x0C:
                const val = this.timer;
                this.timerIntFlag = 0; // Reading clears interrupt flag
                return val;
            case 0x05: // Read Interrupt Flag
            case 0x0D:
                return this.timerIntFlag;
        }
        return 0;
    }

    write(addr, val) {
        switch (addr) {
            case 0x00: this.portA = val; break;
            case 0x01: this.ddrA = val; break;
            case 0x02: this.portB = val; break;
            case 0x03: this.ddrB = val; break;
            // Timer Write (determines interval)
            case 0x14: this.setTimer(val, 1); break;
            case 0x15: this.setTimer(val, 8); break;
            case 0x16: this.setTimer(val, 64); break;
            case 0x17: this.setTimer(val, 1024); break;
        }
    }

    setTimer(val, interval) {
        console.log(`[RIOT] Timer initialized to ${val} with interval ${interval}`);
        this.timer = val;
        this.timerInterval = interval;
        this.timerCycleCounter = 0;
        this.timerIntFlag = 0;
    }

    // Input handling
    setJoystick(p0, p1) {
        // Port A (SWCHA): 
        // Bits 7-4: P0 Joystick (Right, Left, Down, Up)
        // Bits 3-0: P1 Joystick (Right, Left, Down, Up)
        // 0 is pressed
        this.portA = ((p0 & 0x0F) << 4) | (p1 & 0x0F);
    }

    setSwitches(sw) {
        // Port B: Difficulty P1 (7), Difficulty P0 (6), (5,4 unused), Color/BW (3), (2 unused), Select (1), Reset (0)
        this.portB = sw;
    }

    getState() {
        return {
            timer: this.timer, timerInterval: this.timerInterval,
            timerCycleCounter: this.timerCycleCounter, timerIntFlag: this.timerIntFlag,
            portA: this.portA, portB: this.portB, ddrA: this.ddrA, ddrB: this.ddrB
        };
    }

    setState(state) {
        Object.assign(this, state);
    }
}
