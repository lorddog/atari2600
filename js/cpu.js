/**
 * Atari 2600 Evolution - Ultimate Emulator
 * MOS 6502/6507 CPU Emulation
 * 
 * This source is coded and copyright by LordDog 02/2026.
 * The source can be freely used, provided that the credits are given.
 */
export class CPU {
    constructor(memory) {
        this.mem = memory;

        // Registers
        this.pc = 0;       // Program Counter
        this.s = 0xFD;     // Stack Pointer
        this.a = 0;        // Accumulator
        this.x = 0;        // X index
        this.y = 0;        // Y index
        this.p = 0x24;     // Processor Status (flags)

        this.pageCrossed = false;

        // Flags
        this.F_CARRY = 0x01;
        this.F_ZERO = 0x02;
        this.F_INTERRUPT = 0x04; // Not used in 2600 (no IRQ line)
        this.F_DECIMAL = 0x08;
        this.F_BREAK = 0x10;
        this.F_UNUSED = 0x20; // Always 1
        this.F_OVERFLOW = 0x40;
        this.F_NEGATIVE = 0x80;

        this.cycles = 0;
        this.totalCycles = 0;
        this.halted = false;
    }

    reset() {
        // Read reset vector from $FFFC-$FFFD
        const lo = this.mem.read(0xFFFC);
        const hi = this.mem.read(0xFFFD);
        this.pc = (hi << 8) | lo;

        this.s = 0xFD;
        this.a = this.x = this.y = 0;
        this.p = 0x24; // Unused bit is always 1, Interrupt disable is 1
        this.cycles = 0;
        this.halted = false;
    }

    step() {
        if (this.halted) return 0;

        const opcode = this.fetch();
        const startCycles = this.cycles;

        this.execute(opcode);

        const spent = this.cycles - startCycles;
        this.totalCycles += spent;
        return spent;
    }

    fetch() {
        const val = this.mem.read(this.pc);
        this.pc = (this.pc + 1) & 0xFFFF;
        return val;
    }

    // Helper for flags
    setFlag(flag, value) {
        if (value) this.p |= flag;
        else this.p &= ~flag;
    }

    getFlag(flag) {
        return (this.p & flag) !== 0;
    }

    updateNZ(val) {
        val &= 0xFF;
        this.setFlag(this.F_ZERO, val === 0);
        this.setFlag(this.F_NEGATIVE, (val & 0x80) !== 0);
    }

    // Addressing Modes
    addrImmediate() {
        return this.fetch(); // Value itself
    }

    addrZeroPage() {
        return this.fetch();
    }

    addrZeroPageX() {
        return (this.fetch() + this.x) & 0xFF;
    }

    addrZeroPageY() {
        return (this.fetch() + this.y) & 0xFF;
    }

    addrAbsolute() {
        const lo = this.fetch();
        const hi = this.fetch();
        return (hi << 8) | lo;
    }

    addrAbsoluteX() {
        const lo = this.fetch();
        const hi = this.fetch();
        const addr = (hi << 8) | lo;
        const result = (addr + this.x) & 0xFFFF;
        this.pageCrossed = (addr & 0xFF00) !== (result & 0xFF00);
        return result;
    }

    addrAbsoluteY() {
        const lo = this.fetch();
        const hi = this.fetch();
        const addr = (hi << 8) | lo;
        const result = (addr + this.y) & 0xFFFF;
        this.pageCrossed = (addr & 0xFF00) !== (result & 0xFF00);
        return result;
    }

    addrIndirectX() {
        let base = (this.fetch() + this.x) & 0xFF;
        const lo = this.mem.read(base);
        const hi = this.mem.read((base + 1) & 0xFF);
        return (hi << 8) | lo;
    }

    addrIndirectY() {
        let base = this.fetch();
        const lo = this.mem.read(base);
        const hi = this.mem.read((base + 1) & 0xFF);
        const addr = (hi << 8) | lo;
        const result = (addr + this.y) & 0xFFFF;
        this.pageCrossed = (addr & 0xFF00) !== (result & 0xFF00);
        return result;
    }

    // Main execution loop (simplified for core instructions commonly used in 2600)
    execute(op) {
        this.pageCrossed = false;
        switch (op) {
            // LDA
            case 0xA9: this.a = this.addrImmediate(); this.cycles += 2; this.updateNZ(this.a); break;
            case 0xA5: this.a = this.mem.read(this.addrZeroPage()); this.cycles += 3; this.updateNZ(this.a); break;
            case 0xB5: this.a = this.mem.read(this.addrZeroPageX()); this.cycles += 4; this.updateNZ(this.a); break;
            case 0xAD: this.a = this.mem.read(this.addrAbsolute()); this.cycles += 4; this.updateNZ(this.a); break;
            case 0xBD: this.a = this.mem.read(this.addrAbsoluteX()); this.cycles += 4 + (this.pageCrossed ? 1 : 0); this.updateNZ(this.a); break;
            case 0xB9: this.a = this.mem.read(this.addrAbsoluteY()); this.cycles += 4 + (this.pageCrossed ? 1 : 0); this.updateNZ(this.a); break;
            case 0xA1: this.a = this.mem.read(this.addrIndirectX()); this.cycles += 6; this.updateNZ(this.a); break;
            case 0xB1: this.a = this.mem.read(this.addrIndirectY()); this.cycles += 5 + (this.pageCrossed ? 1 : 0); this.updateNZ(this.a); break;

            // LDX
            case 0xA2: this.x = this.addrImmediate(); this.cycles += 2; this.updateNZ(this.x); break;
            case 0xA6: this.x = this.mem.read(this.addrZeroPage()); this.cycles += 3; this.updateNZ(this.x); break;
            case 0xB6: this.x = this.mem.read(this.addrZeroPageY()); this.cycles += 4; this.updateNZ(this.x); break;
            case 0xAE: this.x = this.mem.read(this.addrAbsolute()); this.cycles += 4; this.updateNZ(this.x); break;
            case 0xBE: this.x = this.mem.read(this.addrAbsoluteY()); this.cycles += 4 + (this.pageCrossed ? 1 : 0); this.updateNZ(this.x); break;

            // LDY
            case 0xA0: this.y = this.addrImmediate(); this.cycles += 2; this.updateNZ(this.y); break;
            case 0xA4: this.y = this.mem.read(this.addrZeroPage()); this.cycles += 3; this.updateNZ(this.y); break;
            case 0xB4: this.y = this.mem.read(this.addrZeroPageX()); this.cycles += 4; this.updateNZ(this.y); break;
            case 0xAC: this.y = this.mem.read(this.addrAbsolute()); this.cycles += 4; this.updateNZ(this.y); break;
            case 0xBC: this.y = this.mem.read(this.addrAbsoluteX()); this.cycles += 4 + (this.pageCrossed ? 1 : 0); this.updateNZ(this.y); break;

            // STA
            case 0x85: this.mem.write(this.addrZeroPage(), this.a); this.cycles += 3; break;
            case 0x95: this.mem.write(this.addrZeroPageX(), this.a); this.cycles += 4; break;
            case 0x8D: this.mem.write(this.addrAbsolute(), this.a); this.cycles += 4; break;
            case 0x9D: this.mem.write(this.addrAbsoluteX(), this.a); this.cycles += 5; break;
            case 0x99: this.mem.write(this.addrAbsoluteY(), this.a); this.cycles += 5; break;
            case 0x81: this.mem.write(this.addrIndirectX(), this.a); this.cycles += 6; break;
            case 0x91: this.mem.write(this.addrIndirectY(), this.a); this.cycles += 6; break;

            // STX
            case 0x86: this.mem.write(this.addrZeroPage(), this.x); this.cycles += 3; break;
            case 0x96: this.mem.write(this.addrZeroPageY(), this.x); this.cycles += 4; break;
            case 0x8E: this.mem.write(this.addrAbsolute(), this.x); this.cycles += 4; break;

            // STY
            case 0x84: this.mem.write(this.addrZeroPage(), this.y); this.cycles += 3; break;
            case 0x94: this.mem.write(this.addrZeroPageX(), this.y); this.cycles += 4; break;
            case 0x8C: this.mem.write(this.addrAbsolute(), this.y); this.cycles += 4; break;

            // Branching
            case 0x10: this.branch(!this.getFlag(this.F_NEGATIVE)); break; // BPL
            case 0x30: this.branch(this.getFlag(this.F_NEGATIVE)); break;  // BMI
            case 0x50: this.branch(!this.getFlag(this.F_OVERFLOW)); break; // BVC
            case 0x70: this.branch(this.getFlag(this.F_OVERFLOW)); break;  // BVS
            case 0x90: this.branch(!this.getFlag(this.F_CARRY)); break;    // BCC
            case 0xB0: this.branch(this.getFlag(this.F_CARRY)); break;     // BCS
            case 0xD0: this.branch(!this.getFlag(this.F_ZERO)); break;     // BNE
            case 0xF0: this.branch(this.getFlag(this.F_ZERO)); break;      // BEQ

            // Jumps / Calls
            case 0x4C: this.pc = this.addrAbsolute(); this.cycles += 3; break; // JMP Abs
            case 0x6C: { // JMP Ind
                const addr = this.addrAbsolute();
                const lo = this.mem.read(addr);
                const hi = this.mem.read((addr & 0xFF00) | ((addr + 1) & 0xFF)); // Page wrap bug
                this.pc = (hi << 8) | lo;
                this.cycles += 5;
                break;
            }
            case 0x20: // JSR
                {
                    const lo = this.fetch(); // fetch lo address 
                    // Wait, JSR pushes the address of the LAST byte of the instruction!
                    // This means we push (this.pc) BEFORE fetching the hi byte!
                    const retAddr = this.pc; // This is the address of the hi byte operand
                    this.pushStack(retAddr >> 8);
                    this.pushStack(retAddr & 0xFF);
                    const hi = this.fetch(); // fetch hi address NOW!
                    this.pc = (hi << 8) | lo;
                    this.cycles += 6;
                }
                break;
            case 0x60: { // RTS
                const lo = this.popStack();
                const hi = this.popStack();
                this.pc = ((hi << 8) | lo) + 1;
                this.cycles += 6;
                break;
            }

            // Flags
            case 0x18: this.setFlag(this.F_CARRY, false); this.cycles += 2; break; // CLC
            case 0x38: this.setFlag(this.F_CARRY, true); this.cycles += 2; break;  // SEC
            case 0xD8: this.setFlag(this.F_DECIMAL, false); this.cycles += 2; break; // CLD
            case 0xF8: this.setFlag(this.F_DECIMAL, true); this.cycles += 2; break;  // SED
            case 0x78: this.setFlag(this.F_INTERRUPT, true); this.cycles += 2; break; // SEI
            case 0x58: this.setFlag(this.F_INTERRUPT, false); this.cycles += 2; break; // CLI

            // Comparisons
            // Comparisons
            // CMP
            case 0xC9: this.compare(this.a, this.addrImmediate()); this.cycles += 2; break; // CMP
            case 0xC5: this.compare(this.a, this.mem.read(this.addrZeroPage())); this.cycles += 3; break;
            case 0xD5: this.compare(this.a, this.mem.read(this.addrZeroPageX())); this.cycles += 4; break;
            case 0xCD: this.compare(this.a, this.mem.read(this.addrAbsolute())); this.cycles += 4; break;
            case 0xDD: this.compare(this.a, this.mem.read(this.addrAbsoluteX())); this.cycles += 4; break;
            case 0xD9: this.compare(this.a, this.mem.read(this.addrAbsoluteY())); this.cycles += 4; break;
            case 0xC1: this.compare(this.a, this.mem.read(this.addrIndirectX())); this.cycles += 6; break;
            case 0xD1: this.compare(this.a, this.mem.read(this.addrIndirectY())); this.cycles += 5; break;

            // CPX
            case 0xE0: this.compare(this.x, this.addrImmediate()); this.cycles += 2; break; // CPX
            case 0xE4: this.compare(this.x, this.mem.read(this.addrZeroPage())); this.cycles += 3; break;
            case 0xEC: this.compare(this.x, this.mem.read(this.addrAbsolute())); this.cycles += 4; break;

            // CPY
            case 0xC0: this.compare(this.y, this.addrImmediate()); this.cycles += 2; break; // CPY
            case 0xC4: this.compare(this.y, this.mem.read(this.addrZeroPage())); this.cycles += 3; break;
            case 0xCC: this.compare(this.y, this.mem.read(this.addrAbsolute())); this.cycles += 4; break;

            // Inc / Dec
            case 0xE8: this.x = (this.x + 1) & 0xFF; this.updateNZ(this.x); this.cycles += 2; break; // INX
            case 0xC8: this.y = (this.y + 1) & 0xFF; this.updateNZ(this.y); this.cycles += 2; break; // INY
            case 0xCA: this.x = (this.x - 1) & 0xFF; this.updateNZ(this.x); this.cycles += 2; break; // DEX
            case 0x88: this.y = (this.y - 1) & 0xFF; this.updateNZ(this.y); this.cycles += 2; break; // DEY

            case 0xE6: this.incremental(this.addrZeroPage(), 1); this.cycles += 5; break; // INC
            case 0xF6: this.incremental(this.addrZeroPageX(), 1); this.cycles += 6; break;
            case 0xEE: this.incremental(this.addrAbsolute(), 1); this.cycles += 6; break;
            case 0xFE: this.incremental(this.addrAbsoluteX(), 1); this.cycles += 7; break;

            case 0xC6: this.incremental(this.addrZeroPage(), -1); this.cycles += 5; break; // DEC
            case 0xD6: this.incremental(this.addrZeroPageX(), -1); this.cycles += 6; break;
            case 0xCE: this.incremental(this.addrAbsolute(), -1); this.cycles += 6; break;
            case 0xDE: this.incremental(this.addrAbsoluteX(), -1); this.cycles += 7; break;

            // Transfer
            case 0xAA: this.x = this.a; this.updateNZ(this.x); this.cycles += 2; break; // TAX
            case 0x8A: this.a = this.x; this.updateNZ(this.a); this.cycles += 2; break; // TXA
            case 0xA8: this.y = this.a; this.updateNZ(this.y); this.cycles += 2; break; // TAY
            case 0x98: this.a = this.y; this.updateNZ(this.a); this.cycles += 2; break; // TYA
            case 0xBA: this.x = this.s; this.updateNZ(this.x); this.cycles += 2; break; // TSX
            case 0x9A: this.s = this.x; this.cycles += 2; break; // TXS

            // Stack
            case 0x48: this.pushStack(this.a); this.cycles += 3; break; // PHA
            case 0x68: this.a = this.popStack(); this.updateNZ(this.a); this.cycles += 4; break; // PLA

            // Arithmetic
            // ADC
            case 0x69: this.adc(this.addrImmediate()); this.cycles += 2; break; // ADC Imm
            case 0x65: this.adc(this.mem.read(this.addrZeroPage())); this.cycles += 3; break;
            case 0x75: this.adc(this.mem.read(this.addrZeroPageX())); this.cycles += 4; break;
            case 0x6D: this.adc(this.mem.read(this.addrAbsolute())); this.cycles += 4; break;
            case 0x7D: this.adc(this.mem.read(this.addrAbsoluteX())); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x79: this.adc(this.mem.read(this.addrAbsoluteY())); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x61: this.adc(this.mem.read(this.addrIndirectX())); this.cycles += 6; break;
            case 0x71: this.adc(this.mem.read(this.addrIndirectY())); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break;

            // SBC
            case 0xE9: this.sbc(this.addrImmediate()); this.cycles += 2; break; // SBC Imm
            case 0xE5: this.sbc(this.mem.read(this.addrZeroPage())); this.cycles += 3; break;
            case 0xF5: this.sbc(this.mem.read(this.addrZeroPageX())); this.cycles += 4; break;
            case 0xED: this.sbc(this.mem.read(this.addrAbsolute())); this.cycles += 4; break;
            case 0xFD: this.sbc(this.mem.read(this.addrAbsoluteX())); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0xF9: this.sbc(this.mem.read(this.addrAbsoluteY())); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0xE1: this.sbc(this.mem.read(this.addrIndirectX())); this.cycles += 6; break;
            case 0xF1: this.sbc(this.mem.read(this.addrIndirectY())); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break;

            // Shifts
            case 0x0A: this.a = this.asl(this.a); this.cycles += 2; break; // ASL Acc
            case 0x06: this.aslAddr(this.addrZeroPage()); this.cycles += 5; break;
            case 0x16: this.aslAddr(this.addrZeroPageX()); this.cycles += 6; break;
            case 0x0E: this.aslAddr(this.addrAbsolute()); this.cycles += 6; break;
            case 0x1E: this.aslAddr(this.addrAbsoluteX()); this.cycles += 7; break;

            case 0x4A: this.a = this.lsr(this.a); this.cycles += 2; break; // LSR Acc
            case 0x46: this.lsrAddr(this.addrZeroPage()); this.cycles += 5; break;
            case 0x56: this.lsrAddr(this.addrZeroPageX()); this.cycles += 6; break;
            case 0x4E: this.lsrAddr(this.addrAbsolute()); this.cycles += 6; break;
            case 0x5E: this.lsrAddr(this.addrAbsoluteX()); this.cycles += 7; break;

            case 0x2A: this.a = this.rol(this.a); this.cycles += 2; break; // ROL Acc
            case 0x26: this.rolAddr(this.addrZeroPage()); this.cycles += 5; break;
            case 0x36: this.rolAddr(this.addrZeroPageX()); this.cycles += 6; break;
            case 0x2E: this.rolAddr(this.addrAbsolute()); this.cycles += 6; break;
            case 0x3E: this.rolAddr(this.addrAbsoluteX()); this.cycles += 7; break;

            case 0x6A: this.a = this.ror(this.a); this.cycles += 2; break; // ROR Acc
            case 0x66: this.rorAddr(this.addrZeroPage()); this.cycles += 5; break;
            case 0x76: this.rorAddr(this.addrZeroPageX()); this.cycles += 6; break;
            case 0x6E: this.rorAddr(this.addrAbsolute()); this.cycles += 6; break;
            case 0x7E: this.rorAddr(this.addrAbsoluteX()); this.cycles += 7; break;

            // Logical
            // AND
            case 0x29: this.a &= this.addrImmediate(); this.updateNZ(this.a); this.cycles += 2; break; // AND
            case 0x25: this.a &= this.mem.read(this.addrZeroPage()); this.updateNZ(this.a); this.cycles += 3; break;
            case 0x35: this.a &= this.mem.read(this.addrZeroPageX()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x2D: this.a &= this.mem.read(this.addrAbsolute()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x3D: this.a &= this.mem.read(this.addrAbsoluteX()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x39: this.a &= this.mem.read(this.addrAbsoluteY()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x21: this.a &= this.mem.read(this.addrIndirectX()); this.updateNZ(this.a); this.cycles += 6; break;
            case 0x31: this.a &= this.mem.read(this.addrIndirectY()); this.updateNZ(this.a); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break;

            // ORA
            case 0x09: this.a |= this.addrImmediate(); this.updateNZ(this.a); this.cycles += 2; break; // ORA
            case 0x05: this.a |= this.mem.read(this.addrZeroPage()); this.updateNZ(this.a); this.cycles += 3; break;
            case 0x15: this.a |= this.mem.read(this.addrZeroPageX()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x0D: this.a |= this.mem.read(this.addrAbsolute()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x1D: this.a |= this.mem.read(this.addrAbsoluteX()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x19: this.a |= this.mem.read(this.addrAbsoluteY()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x01: this.a |= this.mem.read(this.addrIndirectX()); this.updateNZ(this.a); this.cycles += 6; break;
            case 0x11: this.a |= this.mem.read(this.addrIndirectY()); this.updateNZ(this.a); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break;

            // EOR
            case 0x49: this.a ^= this.addrImmediate(); this.updateNZ(this.a); this.cycles += 2; break; // EOR
            case 0x45: this.a ^= this.mem.read(this.addrZeroPage()); this.updateNZ(this.a); this.cycles += 3; break;
            case 0x55: this.a ^= this.mem.read(this.addrZeroPageX()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x4D: this.a ^= this.mem.read(this.addrAbsolute()); this.updateNZ(this.a); this.cycles += 4; break;
            case 0x5D: this.a ^= this.mem.read(this.addrAbsoluteX()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x59: this.a ^= this.mem.read(this.addrAbsoluteY()); this.updateNZ(this.a); this.cycles += 4 + (this.pageCrossed ? 1 : 0); break;
            case 0x41: this.a ^= this.mem.read(this.addrIndirectX()); this.updateNZ(this.a); this.cycles += 6; break;
            case 0x51: this.a ^= this.mem.read(this.addrIndirectY()); this.updateNZ(this.a); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break;

            // BIT
            case 0x24: this.bit(this.mem.read(this.addrZeroPage())); this.cycles += 3; break; // BIT
            case 0x2C: this.bit(this.mem.read(this.addrAbsolute())); this.cycles += 4; break;

            // TIA specific/misc
            case 0x00: { // BRK
                const retAddr = (this.pc + 1) & 0xFFFF; // fetch() already incremented pc, so BRK effectively adds 2 (opcode + padding)
                this.pushStack(retAddr >> 8);
                this.pushStack(retAddr & 0xFF);
                // Push status with Break flag (0x10) and Unused flag (0x20) set
                this.pushStack(this.p | this.F_BREAK | this.F_UNUSED);
                this.setFlag(this.F_INTERRUPT, true); // Disable interrupts

                const lo = this.mem.read(0xFFFE);
                const hi = this.mem.read(0xFFFF);
                this.pc = (hi << 8) | lo;
                this.cycles += 7;
                break;
            }
            case 0xEA: this.cycles += 2; break; // NOP

            case 0x08: this.pushStack(this.p | this.F_BREAK | this.F_UNUSED); this.cycles += 3; break; // PHP
            case 0x28: this.p = this.popStack(); this.cycles += 4; break; // PLP
            case 0xB8: this.setFlag(this.F_OVERFLOW, false); this.cycles += 2; break; // CLV

            // *** ILLEGAL OPCODES ***
            // LAX
            case 0xAF: { const v = this.mem.read(this.addrAbsolute()); this.a = this.x = v; this.updateNZ(v); this.cycles += 4; break; }
            case 0xA7: { const v = this.mem.read(this.addrZeroPage()); this.a = this.x = v; this.updateNZ(v); this.cycles += 3; break; }
            case 0xB7: { const v = this.mem.read(this.addrZeroPageY()); this.a = this.x = v; this.updateNZ(v); this.cycles += 4; break; }
            case 0xA3: { const v = this.mem.read(this.addrIndirectX()); this.a = this.x = v; this.updateNZ(v); this.cycles += 6; break; }
            case 0xB3: { const v = this.mem.read(this.addrIndirectY()); this.a = this.x = v; this.updateNZ(v); this.cycles += 5 + (this.pageCrossed ? 1 : 0); break; }

            // SAX
            case 0x87: this.mem.write(this.addrZeroPage(), this.a & this.x); this.cycles += 3; break;
            case 0x97: this.mem.write(this.addrZeroPageY(), this.a & this.x); this.cycles += 4; break;
            case 0x8F: this.mem.write(this.addrAbsolute(), this.a & this.x); this.cycles += 4; break;
            case 0x83: this.mem.write(this.addrIndirectX(), this.a & this.x); this.cycles += 6; break;

            // DCP (DEC then CMP)
            case 0xC7: { const a = this.addrZeroPage(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 5; break; }
            case 0xD7: { const a = this.addrZeroPageX(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 6; break; }
            case 0xCF: { const a = this.addrAbsolute(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 6; break; }
            case 0xDF: { const a = this.addrAbsoluteX(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 7; break; }
            case 0xDB: { const a = this.addrAbsoluteY(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 7; break; }
            case 0xC3: { const a = this.addrIndirectX(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 8; break; }
            case 0xD3: { const a = this.addrIndirectY(); this.incremental(a, -1); this.compare(this.a, this.mem.read(a)); this.cycles += 8; break; }

            // ISB / ISC (INC then SBC)
            case 0xE7: { const a = this.addrZeroPage(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 5; break; }
            case 0xF7: { const a = this.addrZeroPageX(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 6; break; }
            case 0xEF: { const a = this.addrAbsolute(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 6; break; }
            case 0xFF: { const a = this.addrAbsoluteX(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 7; break; }
            case 0xFB: { const a = this.addrAbsoluteY(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 7; break; }
            case 0xE3: { const a = this.addrIndirectX(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 8; break; }
            case 0xF3: { const a = this.addrIndirectY(); this.incremental(a, 1); this.sbc(this.mem.read(a)); this.cycles += 8; break; }

            // Many more would be needed for a 100% complete core, 
            // but this covers the bulk used in 2600 games.
            default:
                if (!this.halted) {
                    console.warn(`Unkown opcode: 0x${op.toString(16)} at 0x${(this.pc - 1).toString(16)}`);
                }
                this.cycles += 2; // Treat unknown roughly like NOP
        }
    }

    branch(condition) {
        const offset = this.fetch();
        this.cycles += 2;
        if (condition) {
            const rel = (offset & 0x80) ? (offset - 256) : offset;
            const newPc = (this.pc + rel) & 0xFFFF;
            if ((newPc & 0xFF00) !== (this.pc & 0xFF00)) this.cycles += 2; // Page crossing
            else this.cycles += 1;
            this.pc = newPc;
        }
    }

    compare(reg, val) {
        const res = (reg - val) & 0xFF;
        this.setFlag(this.F_CARRY, reg >= val);
        this.updateNZ(res);
    }

    incremental(addr, amount) {
        const val = (this.mem.read(addr) + amount) & 0xFF;
        this.mem.write(addr, val);
        this.updateNZ(val);
    }

    pushStack(val) {
        this.mem.write(0x100 | this.s, val);
        this.s = (this.s - 1) & 0xFF;
    }

    popStack() {
        this.s = (this.s + 1) & 0xFF;
        return this.mem.read(0x100 | this.s);
    }

    adc(val) {
        val &= 0xFF;
        const carry = this.getFlag(this.F_CARRY) ? 1 : 0;
        let sum;

        if (this.getFlag(this.F_DECIMAL)) {
            let low = (this.a & 0x0F) + (val & 0x0F) + carry;
            let halfCarry = 0;
            if (low > 0x09) {
                low = (low + 0x06) & 0x0F;
                halfCarry = 1;
            }
            let high = (this.a >> 4) + (val >> 4) + halfCarry;

            // Decimal Z flag uses the binary result in standard 6502!
            this.updateNZ((this.a + val + carry) & 0xFF);

            // Overflow in BCD is weird, usually checked before high adjust
            this.setFlag(this.F_OVERFLOW, ((this.a ^ high << 4) & ~(this.a ^ val) & 0x80) !== 0);

            if (high > 0x09) {
                high = (high + 0x06) & 0x0F;
                this.setFlag(this.F_CARRY, true);
            } else {
                this.setFlag(this.F_CARRY, false);
            }

            sum = (high << 4) | low;
        } else {
            sum = this.a + val + carry;
            this.setFlag(this.F_CARRY, sum > 0xFF);
            this.setFlag(this.F_OVERFLOW, (~(this.a ^ val) & (this.a ^ sum) & 0x80) !== 0);
            this.updateNZ(sum);
        }
        this.a = sum & 0xFF;
    }

    bit(val) {
        this.setFlag(this.F_ZERO, (this.a & val) === 0);
        this.setFlag(this.F_NEGATIVE, (val & 0x80) !== 0);
        this.setFlag(this.F_OVERFLOW, (val & 0x40) !== 0);
    }

    sbc(val) {
        val &= 0xFF;
        const oldCarry = this.getFlag(this.F_CARRY) ? 1 : 0;
        let diff;

        if (this.getFlag(this.F_DECIMAL)) {
            let low = (this.a & 0x0F) - (val & 0x0F) - (1 - oldCarry);
            let halfBorrow = 0;
            if (low < 0) {
                low = (low - 0x06) & 0x0F;
                halfBorrow = 1;
            }
            let high = (this.a >> 4) - (val >> 4) - halfBorrow;

            // Z, N, V use binary subtract
            const binDiff = this.a - val - (1 - oldCarry);
            this.updateNZ(binDiff & 0xFF);
            this.setFlag(this.F_OVERFLOW, ((this.a ^ binDiff) & (this.a ^ val) & 0x80) !== 0);

            if (high < 0) {
                high = (high - 0x06) & 0x0F;
                this.setFlag(this.F_CARRY, false);
            } else {
                this.setFlag(this.F_CARRY, true);
            }
            diff = (high << 4) | low;
        } else {
            diff = this.a - val - (1 - oldCarry);
            this.setFlag(this.F_CARRY, diff >= 0);
            this.setFlag(this.F_OVERFLOW, ((this.a ^ diff) & (this.a ^ val) & 0x80) !== 0);
            this.updateNZ(diff);
        }
        this.a = diff & 0xFF;
    }

    asl(val) {
        this.setFlag(this.F_CARRY, (val & 0x80) !== 0);
        val = (val << 1) & 0xFF;
        this.updateNZ(val);
        return val;
    }

    aslAddr(addr) { this.mem.write(addr, this.asl(this.mem.read(addr))); }

    lsr(val) {
        this.setFlag(this.F_CARRY, (val & 0x01) !== 0);
        val >>= 1;
        this.updateNZ(val);
        return val;
    }

    lsrAddr(addr) { this.mem.write(addr, this.lsr(this.mem.read(addr))); }

    rol(val) {
        const oldCarry = this.getFlag(this.F_CARRY) ? 1 : 0;
        this.setFlag(this.F_CARRY, (val & 0x80) !== 0);
        val = ((val << 1) | oldCarry) & 0xFF;
        this.updateNZ(val);
        return val;
    }

    rolAddr(addr) { this.mem.write(addr, this.rol(this.mem.read(addr))); }

    ror(val) {
        const oldCarry = this.getFlag(this.F_CARRY) ? 0x80 : 0;
        this.setFlag(this.F_CARRY, (val & 0x01) !== 0);
        val = (val >> 1) | oldCarry;
        this.updateNZ(val);
        return val;
    }

    rorAddr(addr) { this.mem.write(addr, this.ror(this.mem.read(addr))); }

    // Save/Load state support
    getState() {
        return {
            pc: this.pc, s: this.s, a: this.a, x: this.x, y: this.y, p: this.p,
            halted: this.halted, totalCycles: this.totalCycles
        };
    }

    setState(state) {
        Object.assign(this, state);
    }
}
