/**
 * Atari 2600 Evolution - Ultimate Emulator
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
import { CartridgeFactory } from './cartridge.js';



/**
 * Memory Management Unit for Atari 2600.
 * Handles RAM, ROM mirroring, and register mapping.
 */
export class Memory {
    constructor() {
        this.ram = new Uint8Array(128); // RIOT RAM ($80-$FF)
        this.rom = new Uint8Array(4096); // 4KB ROM window
        this.tia = null;
        this.riot = null;
        this.cart = null;
    }

    setROM(buffer) {
        const data = new Uint8Array(buffer);
        this.fullRom = data;
        this.cart = CartridgeFactory.create(data);
    }

    switchBank(b) {
        this.bank = b;
        const offset = b * 4096;
        if (offset + 4096 <= this.fullRom.length) {
            this.rom = this.fullRom.subarray(offset, offset + 4096);
        }
    }

    read(addr) {
        addr &= 0x1FFF; // 13-bit address bus

        let val;
        if (addr >= 0x1000) {
            val = this.cart.read(addr);
        } else {
            val = this.readInternal(addr);
        }

        if (this.cart) {
            this.cart.checkBankSwitch(addr, val);
        }

        return val;
    }

    readInternal(addr) {
        if (addr & 0x0080) {
            if (addr & 0x0200) return this.riot ? this.riot.read(addr & 0x3F) : 0;
            return this.ram[addr & 0x7F];
        } else {
            return this.tia ? this.tia.read(addr & 0x0F) : 0;
        }
    }

    write(addr, val) {
        addr &= 0x1FFF;

        if (this.cart) this.cart.checkBankSwitch(addr, val);

        if (!(addr & 0x1000)) {
            if (addr & 0x0080) {
                if (addr & 0x0200) {
                    if (this.riot) this.riot.write(addr & 0x3F, val);
                } else {
                    this.ram[addr & 0x7F] = val;
                }
            } else {
                if (this.tia) this.tia.write(addr & 0x3F, val);
            }
            return;
        }

        this.cart.write(addr, val);
    }

    getState() {
        return {
            ram: Array.from(this.ram)
        };
    }

    setState(state) {
        this.ram.set(state.ram);
    }
}
