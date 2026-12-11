const button = document.querySelector("#play");
const status = document.querySelector("#status");
const still = document.querySelector("#still");
const loop = document.querySelector("#loop");

let animation;
let playing = false;
let loading = false;

function loadPlayer() {
  if (window.lottie) return Promise.resolve(window.lottie);

  return new Promise((resolve, reject) => {
    const source = document.createElement("script");
    source.src = "lottie_svg.min.js";
    source.onload = () => resolve(window.lottie);
    source.onerror = reject;
    document.head.append(source);
  });
}

async function createAnimation() {
  const [player, response] = await Promise.all([
    loadPlayer(),
    fetch("document-handoff.lottie.json"),
  ]);
  if (!response.ok) throw new Error("Animation file could not be loaded");
  const animationData = await response.json();
  const instance = player.loadAnimation({
    container: loop,
    renderer: "svg",
    autoplay: false,
    loop: true,
    animationData,
  });

  try {
    await new Promise((resolve, reject) => {
      const fail = () => {
        clearTimeout(timeout);
        reject(new Error("Animation renderer could not start"));
      };
      const timeout = setTimeout(fail, 5000);
      instance.addEventListener("data_failed", fail);
      instance.addEventListener("DOMLoaded", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  } catch (error) {
    instance.destroy();
    throw error;
  }
  return instance;
}

function updatePlayback() {
  playing = !playing;
  if (playing) {
    animation.play();
    button.textContent = "Pause loop";
  } else {
    animation.pause();
    button.textContent = "Resume loop";
  }
  status.textContent = "";
}

button.hidden = false;
button.addEventListener("click", async () => {
  if (loading) return;
  if (animation) {
    updatePlayback();
    return;
  }

  loading = true;
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Loading animation…";
  try {
    animation = await createAnimation();
    loop.hidden = false;
    still.hidden = true;
    updatePlayback();
  } catch {
    status.textContent = "The preview could not load. You can retry.";
  } finally {
    loading = false;
    button.removeAttribute("aria-disabled");
  }
});
