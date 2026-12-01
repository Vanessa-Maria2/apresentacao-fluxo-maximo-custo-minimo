// Percorre uma lista de passos: avançar, voltar, início, fim, reproduzir com velocidade.
export class Player {
  constructor(onChange) {
    this.steps = [];
    this.index = 0;
    this.onChange = onChange;
    this.timer = null;
    this.speed = 1;
    this.filter = null;
  }

  load(steps) {
    this.stop();
    this.steps = steps;
    this.index = 0;
    this.emit();
  }

  get step() { return this.steps[this.index]; }
  get atEnd() { return this.index >= this.steps.length - 1; }
  get atStart() { return this.index <= 0; }

  go(i) {
    const j = Math.max(0, Math.min(this.steps.length - 1, i));
    if (j === this.index) return false;
    this.index = j;
    this.emit();
    return true;
  }
  next() { return this.go(this.index + 1); }
  prev() { return this.go(this.index - 1); }
  first() { this.stop(); return this.go(0); }
  last() { this.stop(); return this.go(this.steps.length - 1); }

  /** Pula para o próximo passo de um tipo (ex.: 'augment'). */
  nextOfKind(kinds) {
    for (let i = this.index + 1; i < this.steps.length; i++) {
      if (kinds.includes(this.steps[i].kind)) return this.go(i);
    }
    return this.go(this.steps.length - 1);
  }
  prevOfKind(kinds) {
    for (let i = this.index - 1; i >= 0; i--) {
      if (kinds.includes(this.steps[i].kind)) return this.go(i);
    }
    return this.go(0);
  }

  play() {
    this.stop();
    if (this.atEnd) this.go(0);
    const tick = () => {
      if (!this.next()) { this.stop(); return; }
      this.timer = setTimeout(tick, 1400 / this.speed);
    };
    this.timer = setTimeout(tick, 1400 / this.speed);
    this.emit();
  }
  stop() {
    const was = !!this.timer;
    clearTimeout(this.timer);
    this.timer = null;
    if (was) this.emit();
  }
  get playing() { return !!this.timer; }
  toggle() { if (this.playing) this.stop(); else this.play(); }

  emit() { if (this.onChange) this.onChange(this.step, this.index, this.steps.length); }
}
