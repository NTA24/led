import { useEffect, useRef } from 'react';
import './CelebrationEffects.css';

const gold = ['#fff5c2', '#ffd25d', '#ffb338'];
const red = ['#ffd47a', '#ff8c64', '#ff4540'];

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pickColor(palette) {
  return palette[Math.floor(Math.random() * palette.length)];
}

export default function CelebrationEffects() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    let width = 0;
    let height = 0;
    let frameId;
    let lastTime = 0;
    let elapsed = 0;
    let nextLaunch = 0.2;
    let launchOnLeft = false;
    const rockets = [];
    const particles = [];
    const twinkles = Array.from({ length: 38 }, (_, index) => ({
      x: randomBetween(0.04, 0.96),
      y: index % 2 === 0 ? randomBetween(0.08, 0.36) : randomBetween(0.66, 0.94),
      size: randomBetween(2, 5.5),
      phase: randomBetween(0, Math.PI * 2),
      speed: randomBetween(0.8, 2.1),
      color: pickColor(gold),
    }));

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;

      const scale = Math.min(window.devicePixelRatio || 1, 1.5, 1920 / width);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.lineCap = 'round';
    }

    function launchFirework() {
      const targetX = width * (launchOnLeft ? randomBetween(0.13, 0.36) : randomBetween(0.64, 0.87));
      launchOnLeft = !launchOnLeft;
      rockets.push({
        startX: targetX + randomBetween(-0.07, 0.07) * width,
        startY: height * 0.96,
        targetX,
        targetY: height * randomBetween(0.17, 0.34),
        age: 0,
        duration: randomBetween(0.65, 1.05),
        palette: Math.random() < 0.67 ? gold : red,
      });
    }

    function burst(x, y, palette) {
      const speed = Math.min(width, height) * 0.32;
      const count = 96;

      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + randomBetween(-0.035, 0.035);
        const velocity = randomBetween(0.38, 1.08) * speed;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          age: 0,
          duration: randomBetween(1.5, 2.6),
          size: randomBetween(1, 2.5),
          phase: randomBetween(0, Math.PI * 2),
          color: pickColor(palette),
        });
      }
    }

    function drawTwinkles() {
      for (const star of twinkles) {
        const pulse = (Math.sin(elapsed * star.speed + star.phase) + 1) / 2;
        const radius = star.size * (0.6 + pulse * 0.4);
        const x = star.x * width;
        const y = star.y * height;
        context.globalAlpha = 0.18 + pulse * 0.68;
        context.fillStyle = star.color;
        context.beginPath();
        context.moveTo(x, y - radius * 1.9);
        context.lineTo(x + radius * 0.23, y - radius * 0.23);
        context.lineTo(x + radius, y);
        context.lineTo(x + radius * 0.23, y + radius * 0.23);
        context.lineTo(x, y + radius * 1.9);
        context.lineTo(x - radius * 0.23, y + radius * 0.23);
        context.lineTo(x - radius, y);
        context.lineTo(x - radius * 0.23, y - radius * 0.23);
        context.closePath();
        context.fill();
      }
    }

    function drawRockets(delta) {
      for (let index = rockets.length - 1; index >= 0; index -= 1) {
        const rocket = rockets[index];
        rocket.age += delta;
        const progress = Math.min(rocket.age / rocket.duration, 1);
        const travel = 1 - (1 - progress) ** 2;
        const trailTravel = 1 - (1 - Math.max(0, progress - 0.10)) ** 2;
        const dx = rocket.targetX - rocket.startX;
        const dy = rocket.targetY - rocket.startY;
        const x = rocket.startX + dx * travel;
        const y = rocket.startY + dy * travel;

        context.globalAlpha = 0.9;
        context.strokeStyle = rocket.palette[0];
        context.lineWidth = 2.5;
        context.beginPath();
        context.moveTo(rocket.startX + dx * trailTravel, rocket.startY + dy * trailTravel);
        context.lineTo(x, y);
        context.stroke();

        if (progress === 1) {
          burst(rocket.targetX, rocket.targetY, rocket.palette);
          rockets.splice(index, 1);
        }
      }
    }

    function drawParticles(delta) {
      const drag = 0.56 ** delta;

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        particle.age += delta;

        if (particle.age >= particle.duration) {
          particles.splice(index, 1);
          continue;
        }

        particle.vx *= drag;
        particle.vy = particle.vy * drag + 48 * delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;

        const fade = (1 - particle.age / particle.duration) ** 0.75;
        const flicker = 0.85 + 0.15 * Math.sin(particle.age * 20 + particle.phase);
        context.strokeStyle = particle.color;
        context.beginPath();
        context.moveTo(particle.x - particle.vx * 0.09, particle.y - particle.vy * 0.09);
        context.lineTo(particle.x, particle.y);
        context.globalAlpha = fade * 0.28;
        context.lineWidth = particle.size * 4;
        context.stroke();
        context.globalAlpha = fade * flicker;
        context.lineWidth = particle.size;
        context.stroke();

        context.fillStyle = '#fff5ce';
        context.globalAlpha = fade * flicker;
        context.fillRect(particle.x - 0.6, particle.y - 0.6, 1.2, 1.2);
      }
    }

    function animate(time) {
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
      lastTime = time;
      elapsed += delta;
      context.clearRect(0, 0, width, height);

      if (width && height && elapsed >= nextLaunch) {
        launchFirework();
        nextLaunch = elapsed + randomBetween(0.7, 1.15);
      }

      drawTwinkles();
      drawRockets(delta);
      drawParticles(delta);
      context.globalAlpha = 1;
      frameId = requestAnimationFrame(animate);
    }

    resize();
    if (width && height) burst(width * 0.25, height * 0.27, gold);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frameId = requestAnimationFrame(animate);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, []);

  return <canvas className="celebration-effects" ref={canvasRef} aria-hidden="true" />;
}
