const menuToggle = document.querySelector(".menu-toggle");
const menu = document.querySelector("#primary-menu");

if (menuToggle && menu) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menu.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });
}

document.querySelectorAll(".accordion details").forEach((item) => {
  item.addEventListener("toggle", () => {
    if (!item.open) return;

    document.querySelectorAll(".accordion details").forEach((other) => {
      if (other !== item) other.removeAttribute("open");
    });
  });
});

document.querySelectorAll("[data-carousel]").forEach((carousel) => {
  const track = carousel.querySelector("[data-carousel-track]");
  const cards = Array.from(track?.children || []);

  if (!track || cards.length === 0) return;

  cards.forEach((card) => {
    const clone = card.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
  });

  const updateCarouselDistance = () => {
    const firstClone = track.children[cards.length];
    if (!firstClone) return;

    const distance = firstClone.offsetLeft - cards[0].offsetLeft;
    track.style.setProperty("--carousel-distance", `${distance}px`);
    track.classList.add("is-marquee");
  };

  window.addEventListener("resize", updateCarouselDistance);
  window.requestAnimationFrame(updateCarouselDistance);
});

window.setTimeout(() => {
  document.querySelectorAll("[data-roof-viewer]:not(.is-ready) .roof-3d-fallback").forEach((fallback) => {
    fallback.textContent = window.location.protocol === "file:"
      ? "Abra em http://127.0.0.1:5173 para carregar o 3D"
      : "Ainda carregando o modelo 3D";
  });
}, 4500);
