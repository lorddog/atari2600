/**
 * Atari 2600 Evolution - Ultimate Emulator
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
class Cartridge {
    constructor(romData) {
        this.rom = new Uint8Array(romData);
        this.size = this.rom.length;
    }

    read(addr) {
        return 0; // To be overridden
    }

    write(addr, val) {
        // To be overridden
    }

    checkBankSwitch(addr, val) {
        // Intercept all memory accesses. Default is do nothing.
    }
}

class Cart2K4K extends Cartridge {
    constructor(romData) {
        super(romData);
        this.mask = this.size - 1;
    }

    read(addr) {
        return this.rom[addr & this.mask];
    }
}

class CartF8 extends Cartridge {
    constructor(romData) {
        super(romData);
        this.bankOffset = 0; // Starts in bank 0
        // F8 has 2 banks of 4K
        this.bank0Offset = 0;
        this.bank1Offset = 4096;
    }

    read(addr) {
        addr &= 0x0FFF;

        if (addr === 0x0FF8) {
            this.bankOffset = this.bank0Offset;
        } else if (addr === 0x0FF9) {
            this.bankOffset = this.bank1Offset;
        }

        return this.rom[this.bankOffset + addr];
    }

    write(addr, val) {
        addr &= 0x0FFF;
        if (addr === 0x0FF8) {
            this.bankOffset = this.bank0Offset;
        } else if (addr === 0x0FF9) {
            this.bankOffset = this.bank1Offset;
        }
    }
}

class CartF6 extends Cartridge {
    constructor(romData) {
        super(romData);
        this.bankOffset = 0; // Starts in bank 0
        // F6 has 4 banks of 4K
    }

    read(addr) {
        addr &= 0x0FFF;

        if (addr >= 0x0FF6 && addr <= 0x0FF9) {
            this.bankOffset = (addr - 0x0FF6) * 4096;
        }

        return this.rom[this.bankOffset + addr];
    }

    write(addr, val) {
        addr &= 0x0FFF;
        if (addr >= 0x0FF6 && addr <= 0x0FF9) {
            this.bankOffset = (addr - 0x0FF6) * 4096;
        }
    }
}

class CartE0 extends Cartridge {
    constructor(romData) {
        super(romData);
        // E0 maps 1K slices.
        // There are 4 segments of 1K into the 4K window (0x1000-0x1FFF).
        // 0x1000-0x13FF (Segment 0)
        // 0x1400-0x17FF (Segment 1)
        // 0x1800-0x1BFF (Segment 2)
        // 0x1C00-0x1FFF (Segment 3) -> Always bank 7 (last 1K)

        this.segmentOffsets = [0, 1024, 2048, 7168]; // Bank 0, 1, 2, 7 by default?
        // Stella E0 Cartridge initialization usually puts banks 0,1,2 in segments 0,1,2 and bank 7 in segment 3.
        // Let's implement full E0
    }

    read(addr) {
        addr &= 0x0FFF;

        // Hotspots for E0 are from 0x0FE0 to 0x0FF8
        if (addr >= 0x0FE0 && addr <= 0x0FF8) {
            // Address determines which segment gets which bank.
            // 0xFE0 - 0xFE7 -> Segment 0 gets Bank 0-7
            // 0xFE8 - 0xFEF -> Segment 1 gets Bank 0-7
            // 0xFF0 - 0xFF7 -> Segment 2 gets Bank 0-7
            if (addr >= 0x0FE0 && addr <= 0x0FE7) {
                this.segmentOffsets[0] = (addr - 0x0FE0) * 1024;
            } else if (addr >= 0x0FE8 && addr <= 0x0FEF) {
                this.segmentOffsets[1] = (addr - 0x0FE8) * 1024;
            } else if (addr >= 0x0FF0 && addr <= 0x0FF7) {
                this.segmentOffsets[2] = (addr - 0x0FF0) * 1024;
            }
        }

        const segment = addr >> 10; // 0, 1, 2, or 3
        const offset = addr & 0x03FF;
        return this.rom[this.segmentOffsets[segment] + offset];
    }

    write(addr, val) {
        addr &= 0x0FFF;

        if (addr >= 0x0FE0 && addr <= 0x0FF8) {
            if (addr >= 0x0FE0 && addr <= 0x0FE7) {
                this.segmentOffsets[0] = (addr - 0x0FE0) * 1024;
            } else if (addr >= 0x0FE8 && addr <= 0x0FEF) {
                this.segmentOffsets[1] = (addr - 0x0FE8) * 1024;
            } else if (addr >= 0x0FF0 && addr <= 0x0FF7) {
                this.segmentOffsets[2] = (addr - 0x0FF0) * 1024;
            }
        }
    }
}

class CartDPC extends Cartridge {
    constructor(romData) {
        super(romData.subarray(0, 8192)); // CPU code is first 8K
        this.displayRom = romData.subarray(8192, 8192 + 2048); // DPC has 2K graphics ROM appended
        this.bankOffset = 4096; // DPC typically boots in Bank 1

        this.tops = new Uint8Array(8);
        this.bottoms = new Uint8Array(8);
        this.counters = new Uint16Array(8); // 11-bit counters
        this.flags = new Uint8Array(8);
        this.musicMode = new Uint8Array(3); // Fetchers 5, 6, 7
        this.random = 1;
        this.musicClockAccumulator = 0;
        this.audioCycles = 0;
    }

    clockRandom() {
        const bit = ((this.random >> 3) ^ (this.random >> 4) ^ (this.random >> 5) ^ (this.random >> 7)) & 1;
        this.random = ((this.random << 1) | (~bit & 1)) & 0xFF;
    }

    updateMusicModeDataFetchers() {
        const currentCycles = this.cpu ? this.cpu.totalCycles : 0;
        const cyclesDelta = currentCycles - this.audioCycles;
        this.audioCycles = currentCycles;

        if (cyclesDelta === 0) return;

        this.musicClockAccumulator += cyclesDelta;

        const wholeClocks = Math.floor(this.musicClockAccumulator / 60);
        this.musicClockAccumulator -= wholeClocks * 60;

        if (wholeClocks === 0) return;

        for (let x = 5; x <= 7; x++) {
            if (this.musicMode[x - 5]) {
                const top = this.tops[x] + 1;
                let newLow = (this.counters[x] & 0x00FF);

                if (top !== 1) {
                    newLow -= (wholeClocks % top);
                    while (newLow < 0) {
                        newLow += top;
                    }
                } else {
                    newLow = 0;
                }

                if (newLow <= this.bottoms[x]) {
                    this.flags[x] = 0x00;
                } else if (newLow <= this.tops[x]) {
                    this.flags[x] = 0xFF;
                }

                this.counters[x] = (this.counters[x] & 0x0700) | (newLow & 0xFF);
            }
        }
    }

    read(addr) {
        const origAddr = addr;
        addr &= 0x0FFF; // 12-bit address relative to 0x1000 loop

        if (addr >= 0x0000 && addr <= 0x003F) {
            // DPC Data Fetcher read (0x1000 - 0x103F)
            this.clockRandom();

            let result = 0;
            const index = addr & 0x07;
            const func = (addr >> 3) & 0x07;

            if (index < 5 || !this.musicMode[index - 5]) {
                if ((this.counters[index] & 0xFF) === this.tops[index]) {
                    this.flags[index] = 0xFF;
                } else if ((this.counters[index] & 0xFF) === this.bottoms[index]) {
                    this.flags[index] = 0x00;
                }
            }

            switch (func) {
                case 0x00:
                    if (index < 4) {
                        result = this.random;
                    } else {
                        this.updateMusicModeDataFetchers();

                        let i = 0;
                        if (this.musicMode[0] && this.flags[5]) i |= 0x01;
                        if (this.musicMode[1] && this.flags[6]) i |= 0x02;
                        if (this.musicMode[2] && this.flags[7]) i |= 0x04;

                        const musicAmplitudes = [0x00, 0x04, 0x05, 0x09, 0x06, 0x0a, 0x0b, 0x0f];
                        result = musicAmplitudes[i];
                    }
                    break;
                case 0x01:
                    result = this.displayRom[2047 - this.counters[index]];
                    break;
                case 0x02:
                    result = this.displayRom[2047 - this.counters[index]] & this.flags[index];
                    break;
                case 0x07:
                    result = this.flags[index];
                    break;
                default:
                    result = 0;
            }

            if (index < 5 || !this.musicMode[index - 5]) {
                this.counters[index] = (this.counters[index] - 1) & 0x07FF;
            }

            return result;
        } else if (addr === 0x0FF8) {
            this.bankOffset = 0;
        } else if (addr === 0x0FF9) {
            this.bankOffset = 4096;
        }

        return this.rom[this.bankOffset + addr];
    }

    write(addr, val) {
        addr &= 0x0FFF; // 12-bit address relative to 0x1000 loop

        if (addr >= 0x0040 && addr <= 0x007F) {
            // DPC Data Fetcher write (0x1040 - 0x107F)
            this.clockRandom();

            const index = addr & 0x07;
            const func = (addr >> 3) & 0x07;

            switch (func) {
                case 0x00:
                    this.tops[index] = val;
                    this.flags[index] = 0x00;
                    break;
                case 0x01:
                    this.bottoms[index] = val;
                    break;
                case 0x02:
                    if (index >= 5 && this.musicMode[index - 5]) {
                        this.counters[index] = (this.counters[index] & 0x0700) | this.tops[index];
                    } else {
                        this.counters[index] = (this.counters[index] & 0x0700) | val;
                    }
                    break;
                case 0x03:
                    this.counters[index] = ((val & 0x07) << 8) | (this.counters[index] & 0x00FF);
                    if (index >= 5) {
                        this.musicMode[index - 5] = (val & 0x10) ? 1 : 0;
                    }
                    break;
                case 0x06:
                    this.random = 1;
                    break;
            }
        } else if (addr === 0x0FF8) {
            this.bankOffset = 0;
        } else if (addr === 0x0FF9) {
            this.bankOffset = 4096;
        }
    }
}

class CartFE extends Cartridge {
    constructor(romData) {
        super(romData);
        this.bankOffset = 0; // Starts in bank 0
        // Decathlon relies on FE bankswitching.
        // Reading/writing 0x01FE switches bank.
        // It reads from the current bank in memory, and the value controls the bank?
        // Wait, Stella FE: Peek/Poke to 0x01FE...
        // "Bank is determined by D5 of the currently accessed value"
        // In Stella, reading 0x01FE triggers this.
        this.lastAccessWasFE = false;
    }

    read(addr) {
        addr &= 0x0FFF;
        return this.rom[this.bankOffset + addr];
    }

    write(addr, val) {
        // ROM writes do nothing
    }

    checkBankSwitch(addr, val) {
        if (this.lastAccessWasFE) {
            const bank = ((val >> 5) & 1) ? 0 : 1;
            this.bankOffset = bank * 4096;
            this.lastAccessWasFE = false;
        } else {
            this.lastAccessWasFE = (addr === 0x01FE);
        }
    }
}

export class CartridgeFactory {
    static create(romData) {
        const size = romData.length;
        if (size <= 4096) {
            return new Cart2K4K(romData);
        } else if (size >= 10240 && size <= 10496) {
            return new CartDPC(romData);
        } else if (size === 8192) {
            if (romData[4092] === 0x00 && romData[4093] === 0xF0) {
                // Decathlon heuristic
                return new CartFE(romData);
            }
            return new CartF8(romData);
        } else if (size === 16384) {
            return new CartF6(romData);
        } else {
            // Default to 4K for unknown sizes (or handle specific ones like Pitfall 2 which is custom DPC)
            return new Cart2K4K(romData);
        }
    }
}
