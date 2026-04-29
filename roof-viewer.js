import * as THREE from "./vendor/three/three.module.js";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";

const viewers = document.querySelectorAll("[data-roof-viewer]");
const swatches = document.querySelectorAll("[data-roof-color]");
const swatchNextButtons = document.querySelectorAll("[data-swatch-next]");
const roofTabs = document.querySelectorAll("[data-roof-tab]");
const roofCaption = document.querySelector("[data-roof-caption]");
const roofViewers = [];
const ROOF_BASE_SCALE = 1;
const ROOF_FOCUS_SCALE = 1.14;
const ROOF_FOCUS_HOLD = 520;

const getActiveColor = () => {
  const active = document.querySelector("[data-roof-color].active");
  return active?.dataset.roofColor || "#ffdf00";
};

const cloneMaterial = (material) => {
  const cloned = material.clone();
  cloned.metalness = Math.max(cloned.metalness ?? 0, 0.28);
  cloned.roughness = 0.36;
  return cloned;
};

const hasTopLayerParent = (object, root) => {
  let current = object;

  while (current && current !== root.parent) {
    if (current.name?.toLowerCase().includes("cima")) return true;
    current = current.parent;
  }

  return false;
};

const colorMaterial = (material, color) => {
  if (!material?.color) return;
  material.color.set(color);
  material.needsUpdate = true;
};

const setTopColor = (viewer, color) => {
  viewer.topMaterials.forEach((material) => colorMaterial(material, color));
};

const focusRoof = (viewer) => {
  viewer.zoom.targetScale = ROOF_FOCUS_SCALE;
  viewer.zoom.releaseAt = performance.now() + ROOF_FOCUS_HOLD;
};

const setRoofAngle = (viewer, rotationY, rotationX) => {
  const nextRotationY = Number(rotationY);
  const nextRotationX = Number(rotationX);

  if (Number.isFinite(nextRotationY)) {
    viewer.pointer.rotationY = nextRotationY;
  }

  if (Number.isFinite(nextRotationX)) {
    viewer.pointer.rotationX = nextRotationX;
  }
};

const buildViewer = (container) => {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
  const loader = new GLTFLoader();
  const topMaterials = new Set();
  const modelGroup = new THREE.Group();
  const pointer = { active: false, startX: 0, rotationX: -0.34, rotationY: -0.58 };
  const zoom = { targetScale: ROOF_BASE_SCALE, releaseAt: 0 };

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  scene.add(modelGroup);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x59606a, 2.8));

  const keyLight = new THREE.DirectionalLight(0xffffff, 4.2);
  keyLight.position.set(3, 5, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 2.4);
  rimLight.position.set(-3, 2, -4);
  scene.add(rimLight);

  camera.position.set(0, 1.85, 3.1);
  camera.lookAt(0, 0, 0);

  const resize = () => {
    const { width, height } = container.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const applyModelBounds = (model) => {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const largestSide = Math.max(size.x, size.y, size.z);
    const scale = 3.55 / largestSide;

    model.position.sub(center);
    model.scale.multiplyScalar(scale);
  };

  const collectTopMaterials = (model) => {
    model.traverse((object) => {
      if (!object.isMesh) return;

      const isTopLayer = hasTopLayerParent(object, model);

      if (Array.isArray(object.material)) {
        object.material = object.material.map((material) => {
          const cloned = cloneMaterial(material);
          if (isTopLayer) topMaterials.add(cloned);
          return cloned;
        });
      } else if (object.material) {
        object.material = cloneMaterial(object.material);
        if (isTopLayer) topMaterials.add(object.material);
      }
    });
  };

  const animate = () => {
    const now = performance.now();

    if (zoom.targetScale > ROOF_BASE_SCALE && now > zoom.releaseAt) {
      zoom.targetScale = ROOF_BASE_SCALE;
    }

    const zoomSpeed = zoom.targetScale > modelGroup.scale.x ? 0.13 : 0.065;
    const nextScale = modelGroup.scale.x + (zoom.targetScale - modelGroup.scale.x) * zoomSpeed;

    modelGroup.scale.setScalar(nextScale);
    modelGroup.rotation.y += (pointer.rotationY - modelGroup.rotation.y) * 0.055;
    modelGroup.rotation.x += (pointer.rotationX + Math.sin(now * 0.0012) * 0.025 - modelGroup.rotation.x) * 0.06;
    renderer.render(scene, camera);
    window.requestAnimationFrame(animate);
  };

  container.addEventListener("pointerdown", (event) => {
    pointer.active = true;
    pointer.startX = event.clientX;
    container.setPointerCapture(event.pointerId);
  });

  container.addEventListener("pointermove", (event) => {
    if (!pointer.active) return;
    const delta = event.clientX - pointer.startX;
    pointer.startX = event.clientX;
    pointer.rotationY += delta * 0.01;
  });

  container.addEventListener("pointerup", (event) => {
    pointer.active = false;
    container.releasePointerCapture(event.pointerId);
  });

  loader.load(
    container.dataset.model,
    (gltf) => {
      const model = gltf.scene;
      collectTopMaterials(model);
      applyModelBounds(model);
      modelGroup.add(model);
      modelGroup.position.y = -0.03;
      modelGroup.rotation.set(pointer.rotationX, pointer.rotationY, 0.08);
      setTopColor({ topMaterials }, getActiveColor());
      container.classList.add("is-ready");
      resize();
    },
    undefined,
    () => {
      container.querySelector(".roof-3d-fallback").textContent = "Não foi possível carregar o modelo 3D";
    },
  );

  resize();
  window.addEventListener("resize", resize);
  animate();

  return { topMaterials, zoom, pointer };
};

viewers.forEach((container) => {
  roofViewers.push(buildViewer(container));
});

roofTabs.forEach((button) => {
  button.setAttribute("aria-pressed", String(button.classList.contains("is-selected")));

  button.addEventListener("click", () => {
    roofTabs.forEach((tab) => {
      const isSelected = tab === button;
      tab.classList.toggle("is-selected", isSelected);
      tab.setAttribute("aria-pressed", String(isSelected));
    });

    if (roofCaption && button.dataset.caption) {
      roofCaption.textContent = button.dataset.caption;
    }

    roofViewers.forEach((viewer) => {
      setRoofAngle(viewer, button.dataset.roofRotationY, button.dataset.roofRotationX);
      focusRoof(viewer);
    });
  });
});

swatches.forEach((button) => {
  button.setAttribute("aria-pressed", String(button.classList.contains("active")));

  button.addEventListener("click", () => {
    swatches.forEach((swatch) => {
      swatch.classList.toggle("active", swatch === button);
      swatch.setAttribute("aria-pressed", String(swatch === button));
    });

    roofViewers.forEach((viewer) => {
      setTopColor(viewer, button.dataset.roofColor);
      focusRoof(viewer);
    });
  });
});

swatchNextButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const swatchList = button.closest(".swatches")?.querySelector("[data-swatch-list]");

    if (!swatchList) return;

    const isAtEnd = swatchList.scrollLeft + swatchList.clientWidth >= swatchList.scrollWidth - 4;
    const nextScrollLeft = isAtEnd ? 0 : swatchList.scrollLeft + swatchList.clientWidth * 0.78;

    swatchList.scrollTo({
      left: nextScrollLeft,
      behavior: "smooth",
    });
  });
});
