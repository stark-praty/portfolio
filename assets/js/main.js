(() => {
  "use strict";

  const body = document.body;
  body.classList.remove("is-article-visible", "is-switching");
  body.classList.add("scroll-ready");

  // The original template hides the hero while is-preload is present.
  // Reveal it as soon as this script runs, without waiting for every asset.
  const revealPage = () => body.classList.remove("is-preload");
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", revealPage, { once: true });
  } else {
    revealPage();
  }
  window.addEventListener("load", revealPage, { once: true });

  const nav = document.getElementById("site-nav");
  const links = Array.from(document.querySelectorAll("#site-nav a[data-nav]"));
  const sections = links.map(link => document.getElementById(link.dataset.nav)).filter(Boolean);
  const portfolioStage = document.getElementById("portfolio-stage");
  if (portfolioStage && "IntersectionObserver" in window) {
    const stageObserver = new IntersectionObserver(entries => {
      const entry = entries[0];
      if (entry) body.classList.toggle("portfolio-active", entry.isIntersecting);
    }, { threshold: 0.01, rootMargin: "0px 0px -8% 0px" });
    stageObserver.observe(portfolioStage);
  } else if (portfolioStage && window.scrollY >= portfolioStage.offsetTop - window.innerHeight) {
    body.classList.add("portfolio-active");
  }
  const progress = document.querySelector("#scroll-progress span");
  const year = document.getElementById("current-year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Use native browser anchors; never hide the header or switch modal panels.
  links.forEach(link => {
    link.addEventListener("click", event => {
      const target = document.getElementById(link.dataset.nav);
      if (!target) return;
      event.preventDefault();
      body.classList.add("scene-engaged");
      target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", "#" + link.dataset.nav);
    });
  });

  const setActive = id => {
    links.forEach(link => {
      const active = link.dataset.nav === id;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.09, rootMargin: "0px 0px -5% 0px" });

    document.querySelectorAll("#main > article").forEach(section => revealObserver.observe(section));

    const navObserver = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: "-25% 0px -60% 0px", threshold: [0, .15, .35, .6] });
    sections.forEach(section => navObserver.observe(section));
  } else if (sections[0]) {
    setActive(sections[0].id);
  }

  let scrollQueued = false;
  const updateScroll = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    if (progress) progress.style.width = (ratio * 100).toFixed(2) + "%";
    scrollQueued = false;
  };
  window.addEventListener("scroll", () => {
    if (!scrollQueued) {
      window.requestAnimationFrame(updateScroll);
      scrollQueued = true;
    }
  }, { passive: true });
  updateScroll();

  // Interactive WebGL neural-orbit field. No third-party 3D runtime required.
  const canvas = document.getElementById("immersive-scene");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!canvas || reducedMotion) return;

  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, depth: true, powerPreference: "low-power" });
  if (!gl) {
    canvas.style.display = "none";
    return;
  }

  const vertexShader = `
    attribute vec3 aPosition;
    attribute vec3 aColor;
    uniform mat4 uMvp;
    uniform float uPointSize;
    varying vec3 vColor;
    void main() {
      vec4 clip = uMvp * vec4(aPosition, 1.0);
      gl_Position = clip;
      gl_PointSize = uPointSize * (1.15 / (0.72 + clip.w * 0.16));
      vColor = aColor;
    }
  `;
  const fragmentShader = `
    precision mediump float;
    varying vec3 vColor;
    uniform int uPointMode;
    void main() {
      float alpha = 0.44;
      if (uPointMode == 1) {
        float d = length(gl_PointCoord - vec2(0.5));
        alpha = 1.0 - smoothstep(0.12, 0.5, d);
      }
      gl_FragColor = vec4(vColor, alpha);
    }
  `;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      throw new Error("WebGL shader compile failed");
    }
    return shader;
  };

  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexShader));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentShader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("WebGL program link failed");
  } catch (error) {
    canvas.style.display = "none";
    return;
  }

  gl.useProgram(program);
  const loc = {
    position: gl.getAttribLocation(program, "aPosition"),
    color: gl.getAttribLocation(program, "aColor"),
    mvp: gl.getUniformLocation(program, "uMvp"),
    pointSize: gl.getUniformLocation(program, "uPointSize"),
    pointMode: gl.getUniformLocation(program, "uPointMode")
  };

  const sphere = [];
  const count = window.innerWidth < 700 ? 104 : 184;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    const p = [Math.cos(theta) * radius * 1.27, y * 1.27, Math.sin(theta) * radius * 1.27];
    const blend = (Math.sin(theta * .7) + 1) * .5;
    const color = [0.92 - blend * .38, 0.43 + blend * .22, 0.82 + blend * .16];
    sphere.push({ p, color });
  }

  const lineVerts = [];
  const pushLine = (a, b, c1, c2, alphaScale = 1) => {
    const color1 = c1.map(v => v * alphaScale);
    const color2 = c2.map(v => v * alphaScale);
    lineVerts.push(...a, ...color1, ...b, ...color2);
  };

  // Surface mesh: connect each sphere node to its nearest neighbours.
  for (let i = 0; i < sphere.length; i++) {
    const distances = [];
    for (let j = i + 1; j < sphere.length; j++) {
      const a = sphere[i].p, b = sphere[j].p;
      const dx = a[0]-b[0], dy = a[1]-b[1], dz = a[2]-b[2];
      distances.push({ j, d: dx*dx + dy*dy + dz*dz });
    }
    distances.sort((a,b) => a.d - b.d);
    distances.slice(0, 4).forEach(n => pushLine(sphere[i].p, sphere[n.j].p, sphere[i].color, sphere[n.j].color, .58));
  }

  // Three tilted orbital rings around the 3D mesh.
  const rings = 3, segments = 112, ringRadius = 1.78;
  for (let ring = 0; ring < rings; ring++) {
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      const b = ((k + 1) / segments) * Math.PI * 2;
      const point = angle => {
        const u = Math.cos(angle) * ringRadius, v = Math.sin(angle) * ringRadius;
        if (ring === 0) return [u, v * .78, 0];
        if (ring === 1) return [u, 0, v * .78];
        return [0, u, v * .78];
      };
      const c = ring === 1 ? [0.38,0.65,0.98] : [0.88,0.48,0.78];
      pushLine(point(a), point(b), c, c, .47);
    }
  }

  // Outer satellite nodes and sparse links add depth beyond the core sphere.
  const satellites = [];
  for (let i = 0; i < 66; i++) {
    const t = i * 2.399963;
    const y = 1 - 2 * ((i + .5) / 66);
    const r = Math.sqrt(1 - y*y) * (1.9 + .5 * ((i % 7) / 6));
    const p = [Math.cos(t)*r, y*(1.9 + .5*((i%5)/4)), Math.sin(t)*r];
    const c = i % 3 === 0 ? [0.42,0.82,0.86] : [0.82,0.48,0.98];
    satellites.push({p,c});
    if (i % 3 === 0) {
      const nearest = sphere.reduce((best,node)=> {
        const dx=node.p[0]-p[0], dy=node.p[1]-p[1], dz=node.p[2]-p[2];
        const d=dx*dx+dy*dy+dz*dz;
        return d < best.d ? {node,d} : best;
      }, {node:sphere[0],d:Infinity}).node;
      pushLine(p, nearest.p, c, nearest.color, .22);
    }
  }

  const pointVerts = [];
  sphere.forEach(n => pointVerts.push(...n.p, ...n.color));
  satellites.forEach(n => pointVerts.push(...n.p, ...n.c));

  const createBuffer = data => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return buffer;
  };
  const lineBuffer = createBuffer(lineVerts);
  const pointBuffer = createBuffer(pointVerts);
  const stride = 6 * Float32Array.BYTES_PER_ELEMENT;

  const bindBuffer = buffer => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc.position);
    gl.vertexAttribPointer(loc.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
  };

  const perspective = (fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f/aspect,0,0,0,
      0,f,0,0,
      0,0,(far+near)*nf,-1,
      0,0,(2*far*near)*nf,0
    ]);
  };
  const multiply = (a,b) => {
    const out = new Float32Array(16);
    for (let col=0; col<4; col++) for (let row=0; row<4; row++) {
      out[col*4+row] =
        a[0*4+row]*b[col*4+0] +
        a[1*4+row]*b[col*4+1] +
        a[2*4+row]*b[col*4+2] +
        a[3*4+row]*b[col*4+3];
    }
    return out;
  };
  const rotationX = angle => {
    const c=Math.cos(angle),s=Math.sin(angle);
    return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
  };
  const rotationY = angle => {
    const c=Math.cos(angle),s=Math.sin(angle);
    return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
  };
  const translation = (x,y,z) => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]);

  let width=0,height=0, pixelRatio=1, frame=0, lastTime=0;
  let pointerX=0, pointerY=0, targetX=0, targetY=0;
  const resize = () => {
    pixelRatio = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.7);
    width = Math.max(1, Math.floor(window.innerWidth * pixelRatio));
    height = Math.max(1, Math.floor(window.innerHeight * pixelRatio));
    canvas.width=width; canvas.height=height;
    gl.viewport(0,0,width,height);
  };
  window.addEventListener("resize", resize, {passive:true});
  resize();

  window.addEventListener("pointermove", event => {
    targetX = (event.clientX / Math.max(1, window.innerWidth) - .5) * 1.3;
    targetY = (event.clientY / Math.max(1, window.innerHeight) - .5) * .9;
  }, {passive:true});

  const render = timestamp => {
    if (document.hidden) { frame = 0; return; }
    frame = window.requestAnimationFrame(render);
    if (timestamp - lastTime < 28) return;
    lastTime = timestamp;
    pointerX += (targetX-pointerX)*.025;
    pointerY += (targetY-pointerY)*.025;

    const t=timestamp*.00011;
    const rx = -.22 + pointerY*.32 + Math.sin(t*.7)*.08;
    const ry = t + pointerX*.45;
    const shift = window.innerWidth < 700 ? 0 : .82;
    const model = multiply(translation(shift, 0, -4.8), multiply(rotationY(ry), rotationX(rx)));
    const proj = perspective(Math.PI/3.25, width/Math.max(1,height), .1, 40);
    const mvp = multiply(proj, model);

    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.mvp,false,mvp);

    bindBuffer(lineBuffer);
    gl.uniform1i(loc.pointMode,0);
    gl.uniform1f(loc.pointSize,1);
    gl.drawArrays(gl.LINES,0,lineVerts.length/6);

    bindBuffer(pointBuffer);
    gl.uniform1i(loc.pointMode,1);
    gl.uniform1f(loc.pointSize,(window.innerWidth < 700 ? 3.1 : 4.3)*pixelRatio);
    gl.drawArrays(gl.POINTS,0,pointVerts.length/6);
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    } else if (!document.hidden && !frame) {
      frame = window.requestAnimationFrame(render);
    }
  });
  frame=window.requestAnimationFrame(render);
  window.addEventListener("pagehide", () => {
    if (frame) window.cancelAnimationFrame(frame);
    gl.deleteBuffer(lineBuffer);
    gl.deleteBuffer(pointBuffer);
    gl.deleteProgram(program);
  }, {once:true});
})();