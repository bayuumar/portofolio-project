"use strict";

const byId = (id) => document.getElementById(id);
const dataNode = byId("portfolio-data");
const published = JSON.parse(dataNode.textContent);
const pristinePage = document.documentElement.cloneNode(true);
const editorMode = new URLSearchParams(location.search).get("edit") === "1";
const editor = byId("editor");
const projectForm = byId("project-form");
const waInput = byId("wa-input");
let editingId = null;
let busy = false;

// An updated published HTML file starts its own draft.
let checksum = 0;
for (const char of dataNode.textContent) {
  checksum = (Math.imul(checksum, 31) + char.charCodeAt(0)) >>> 0;
}
const draftKey = "bayu-portfolio:" + location.pathname + ":" + checksum;
let data = published;
if (editorMode) {
  try {
    const draft = localStorage.getItem(draftKey);
    if (draft) data = JSON.parse(draft);
  } catch {
    // The editor can still export in browsers that block local storage.
  }
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function externalUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function projectCover(project) {
  if (project.image) {
    const cover = element("img", "cover");
    cover.alt = "Gambar proyek " + project.title;
    cover.loading = "lazy";
    cover.decoding = "async";
    cover.src = project.image;
    return cover;
  }
  if (!project.mock) return null;
  const game = project.mock === "game";
  const cover = element("div", "cover mock " + project.mock);
  cover.setAttribute("aria-hidden", "true");
  const frame = element("div", "mini");
  const title = element("div", "mini-head");
  title.append(element("i"), document.createTextNode(game ? "CODEQUEST" : "BEL SEKOLAH"));
  const tiles = element("div", "mini-body");
  const content = game
    ? [["Misi 01", "Urutan instruksi"], ["▶", "Jalankan"], ["↑", "Maju"], ["↱", "Belok"]]
    : [["07:00", "Bel masuk"], ["09:30", "Istirahat"], ["10:00", "Masuk kelas"], ["12:00", "Pulang"]];
  content.forEach(([value, label], index) => {
    const tile = element("div", index === 0 ? "tile feature" : "tile");
    tile.append(element("strong", "", value), element("small", "", label));
    tiles.append(tile);
  });
  frame.append(title, tiles);
  cover.append(frame);
  return cover;
}

function renderPage() {
  const list = byId("projects");
  list.replaceChildren();
  byId("project-note").textContent = data.projects.length ? "" : "Belum ada proyek yang ditampilkan.";
  data.projects.forEach((project) => {
    const card = element("article", "card");
    const cover = projectCover(project);
    const copy = element("div", "card-copy");
    copy.append(
      element("span", "category", project.category + (project.example ? " · Ilustrasi antarmuka" : "")),
      element("h3", "", project.title),
      element("p", "", project.description)
    );
    const url = externalUrl(project.url);
    if (url) {
      const link = element("a", "project-link", "Buka proyek ↗");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", "Buka proyek " + project.title + " (tab baru)");
      copy.append(link);
    }
    if (cover) card.append(cover);
    card.append(copy);
    list.append(card);
  });

  const number = /^[1-9][0-9]{7,14}$/.test(data.wa) ? data.wa : "";
  const message = encodeURIComponent("Halo Bayu, saya melihat portofolio Anda dan ingin ngobrol tentang proyek.");
  for (const link of document.querySelectorAll("[data-wa]")) {
    link.href = number ? "https://wa.me/" + number + "?text=" + message : "#kontak";
    link.hidden = !number && link.hasAttribute("data-contact");
  }
  byId("wa-notice").hidden = Boolean(number);
}

function setStatus(message) {
  byId("editor-status").textContent = message;
}

function saveDraft(message) {
  renderPage();
  renderEditorList();
  try {
    localStorage.setItem(draftKey, JSON.stringify(data));
    setStatus(message);
  } catch {
    setStatus(message + " Penyimpanan browser tidak tersedia atau penuh. Unduh hasil sebelum menutup halaman.");
  }
}

function resetProjectForm() {
  editingId = null;
  projectForm.reset();
  byId("save-project").textContent = "Tambah proyek";
  byId("cancel-edit").hidden = true;
}

function renderEditorList() {
  const list = byId("editor-list");
  list.replaceChildren();
  for (const project of data.projects) {
    const row = element("div", "editor-row");
    const actions = element("div");
    const edit = element("button", "ghost", "Edit");
    const remove = element("button", "ghost", "Hapus");
    edit.addEventListener("click", () => {
      if (busy) return;
      resetProjectForm();
      editingId = project.id;
      for (const name of ["title", "category", "description", "url"]) {
        projectForm.elements.namedItem(name).value = project[name] || "";
      }
      byId("save-project").textContent = "Simpan proyek";
      byId("cancel-edit").hidden = false;
      projectForm.elements.namedItem("title").focus();
      setStatus("Pilih gambar baru jika ingin mengganti gambar sebelumnya.");
    });
    remove.addEventListener("click", () => {
      if (busy || !confirm("Hapus proyek “" + project.title + "”?")) return;
      if (editingId === project.id) resetProjectForm();
      data = { ...data, projects: data.projects.filter((item) => item.id !== project.id) };
      saveDraft("Proyek dihapus.");
    });
    actions.append(edit, remove);
    row.append(element("span", "", project.title), actions);
    list.append(row);
  }
}

async function prepareImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error("Pilih JPG, PNG, atau WebP dengan ukuran maksimal 12 MB.");
  }
  const image = new Image();
  const blobUrl = URL.createObjectURL(file);
  try {
    image.src = blobUrl;
    await image.decode();
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/webp", 0.86);
    if (result === "data:,") throw new Error("Gambar tidak bisa diproses.");
    return result;
  } catch {
    throw new Error("Gambar tidak bisa dibaca. Coba pilih file lain.");
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

projectForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  const form = new FormData(projectForm);
  const title = form.get("title").trim();
  const category = form.get("category").trim();
  const description = form.get("description").trim();
  const url = form.get("url").trim();
  if (!title || !category || !description) {
    setStatus("Isi nama, kategori, dan deskripsi proyek.");
    return;
  }
  if (url && !externalUrl(url)) {
    setStatus("Tautan proyek harus memakai https:// atau http://.");
    return;
  }
  const existing = data.projects.find((project) => project.id === editingId);
  const file = form.get("image");
  busy = true;
  byId("save-project").disabled = true;
  byId("export").disabled = true;
  try {
    const project = {
      ...existing,
      id: existing?.id ?? (Date.now().toString(36) + Math.random().toString(36).slice(2)),
      title, category, description, url
    };
    if (file?.size) {
      project.image = await prepareImage(file);
      delete project.mock;
      delete project.example;
    }
    const projects = existing
      ? data.projects.map((item) => item.id === project.id ? project : item)
      : [...data.projects, project];
    data = { ...data, projects };
    resetProjectForm();
    saveDraft("Proyek disimpan. Unduh halaman untuk menerbitkan perubahan.");
  } catch (error) {
    setStatus(error.message);
  } finally {
    busy = false;
    byId("save-project").disabled = false;
    byId("export").disabled = false;
  }
});

byId("wa-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const number = waInput.value.replace(/[+\s().-]/g, "");
  if (number && !/^[1-9][0-9]{7,14}$/.test(number)) {
    setStatus("Gunakan kode negara, misalnya awali nomor Indonesia dengan 62.");
    return;
  }
  data = { ...data, wa: number };
  waInput.value = number;
  saveDraft("Pengaturan WhatsApp disimpan.");
});

function downloadPage() {
  const page = pristinePage.cloneNode(true);
  page.querySelector("#portfolio-data").textContent =
    JSON.stringify(data).replace(/</g, "\\u003c");
  const blob = new Blob(["<!doctype html>\n", page.outerHTML], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = element("a");
  link.href = url;
  link.download = "index.html";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  setStatus("Ganti index.html lama dengan file unduhan, lalu unggah ulang.");
}

byId("export").addEventListener("click", downloadPage);
byId("cancel-edit").addEventListener("click", () => {
  if (!busy) resetProjectForm();
});
byId("close-editor").addEventListener("click", () => editor.close());
byId("year").textContent = new Date().getFullYear();
renderPage();

if (editorMode) {
  const open = element("button", "ghost", "Buka editor");
  open.type = "button";
  open.addEventListener("click", () => editor.showModal());
  document.querySelector(".footer").append(open);
  waInput.value = data.wa || "";
  renderEditorList();
  editor.showModal();
}
