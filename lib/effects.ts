export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  score: number;
  combo: number;
  life: number;
  vy: number;
}

export interface ScreenShake {
  intensity: number;
  duration: number;
  elapsed: number;
}

export class EffectsManager {
  particles: Particle[] = [];
  scorePopups: ScorePopup[] = [];
  shake: ScreenShake = { intensity: 0, duration: 0, elapsed: 0 };

  spawnMergeParticles(x: number, y: number, color: string, tier: number) {
    const count = 8 + tier * 2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 2 + Math.random() * 3 + tier * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.4 + Math.random() * 0.3,
        color,
        size: 2 + Math.random() * 3 + tier * 0.3,
      });
    }
  }

  addScorePopup(x: number, y: number, score: number, combo: number) {
    this.scorePopups.push({
      x,
      y,
      score,
      combo,
      life: 1,
      vy: -2,
    });
  }

  triggerShake(tier: number) {
    const intensity = Math.min(2 + tier * 1.5, 20);
    this.shake = { intensity, duration: 0.15 + tier * 0.02, elapsed: 0 };
  }

  update(dt: number) {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1; // gravity
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Update score popups
    for (let i = this.scorePopups.length - 1; i >= 0; i--) {
      const s = this.scorePopups[i];
      s.y += s.vy;
      s.vy -= 0.02;
      s.life -= dt * 1.2;
      if (s.life <= 0) {
        this.scorePopups.splice(i, 1);
      }
    }

    // Update shake
    if (this.shake.elapsed < this.shake.duration) {
      this.shake.elapsed += dt;
    }
  }

  getShakeOffset(): { x: number; y: number } {
    if (this.shake.elapsed >= this.shake.duration) return { x: 0, y: 0 };
    const progress = this.shake.elapsed / this.shake.duration;
    const decay = 1 - progress;
    return {
      x: (Math.random() - 0.5) * this.shake.intensity * decay,
      y: (Math.random() - 0.5) * this.shake.intensity * decay,
    };
  }

  render(ctx: CanvasRenderingContext2D) {
    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Score popups
    for (const s of this.scorePopups) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${16 + s.combo * 4}px sans-serif`;
      ctx.textAlign = "center";
      const text = s.combo > 1 ? `+${s.score} x${s.combo}` : `+${s.score}`;
      ctx.fillText(text, s.x, s.y);
    }
    ctx.globalAlpha = 1;
  }
}
