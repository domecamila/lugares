const db = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);

const estado = {
  mapa: null,
  capas: {},
  datos: {},
  marcadores: {},
  capaActiva: CONFIG.CAPAS[0].id,
  filaSel: null,
  orden: { campo: null, asc: true },
  eligiendoEnMapa: false
};

const $ = (sel) => document.querySelector(sel);

const esMovil = () => window.matchMedia("(max-width: 768px)").matches;

const usaMenuAcciones = () =>
  window.matchMedia("(max-width: 768px) and (min-width: 481px)").matches;

function iniciarMapa() {
  estado.mapa = L.map("mapa", {
    zoomControl: false,
    tap: false,
    touchZoom: true,
    bounceAtZoomLimits: false
  }).setView(
    CONFIG.VISTA_INICIAL.centro,
    CONFIG.VISTA_INICIAL.zoom
  );

  L.control.zoom({ position: "topright" }).addTo(estado.mapa);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(estado.mapa);

  const bases = {};
  CONFIG.MAPAS_BASE.forEach((b) => {
    const capa = L.tileLayer(b.url, b.opciones);
    bases[b.nombre] = capa;
    if (b.porDefecto) capa.addTo(estado.mapa);
  });
  L.control.layers(bases, null, { position: "topright" }).addTo(estado.mapa);

  estado.mapa.on("mousemove", (e) => {
    $("#coords").textContent =
      `Lat ${e.latlng.lat.toFixed(6)} | Lng ${e.latlng.lng.toFixed(6)}`;
  });

  estado.mapa.on("click", (e) => {
    if (!estado.eligiendoEnMapa) return;
    $("#f-lat").value = e.latlng.lat.toFixed(8);
    $("#f-lng").value = e.latlng.lng.toFixed(8);
    terminarClicEnMapa();
    abrirFormulario();
    avisoForm("Coordenada tomada del mapa.", "ok");
  });
}

function coordenadasDe(fila, capa) {
  const g = fila[capa.campoGeom];
  if (g && g.type === "Point" && Array.isArray(g.coordinates)) {
    return [g.coordinates[1], g.coordinates[0]];
  }
  const lat = parseFloat(fila[capa.campoLat]);
  const lng = parseFloat(fila[capa.campoLng]);
  if (!isNaN(lat) && !isNaN(lng)) return [lat, lng];
  return null;
}

function fotosDe(fila, capa) {
  const campos = [capa.campoFoto, ...(capa.camposFotoExtra || [])].filter(Boolean);
  const urls = [];

  campos.forEach((campo) => {
    const v = fila[campo];
    if (!v) return;
    if (Array.isArray(v)) urls.push(...v);
    else if (typeof v === "object") urls.push(...Object.values(v));
    else String(v).split(/[\n,;|]+/).forEach((u) => urls.push(u));
  });

  return urls.map((u) => String(u).trim()).filter((u) => /^https?:\/\//i.test(u));
}

function galeriaHtml(fotos, titulo) {
  if (!fotos.length) return "";

  const imgs = fotos
    .map(
      (u, i) =>
        `<a href="${u}" target="_blank" rel="noopener" class="foto-slide" data-i="${i}">
           <img src="${u}" alt="${titulo}" loading="lazy"
                onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22180%22><rect width=%22100%25%22 height=%22100%25%22 fill=%22%23f1f5f9%22/><text x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 fill=%22%2394a3b8%22 font-size=%2214%22>Imagen no disponible</text></svg>'">
         </a>`
    )
    .join("");

  const puntos =
    fotos.length > 1
      ? `<div class="foto-puntos">${fotos.map((_, i) => `<span data-i="${i}"${i === 0 ? ' class="on"' : ""}></span>`).join("")}</div>`
      : "";

  const flechas =
    fotos.length > 1
      ? `<button class="foto-nav prev" type="button">&#10094;</button>
         <button class="foto-nav next" type="button">&#10095;</button>
         <span class="foto-contador">1 / ${fotos.length}</span>`
      : "";

  return `<div class="galeria" data-total="${fotos.length}">
            <div class="foto-pista">${imgs}</div>${flechas}${puntos}
          </div>`;
}

function popupHtml(fila, capa) {
  const titulo = fila[capa.campoEtiqueta] ?? "";
  const fotos = fotosDe(fila, capa);
  const desc = capa.campoDescripcion ? fila[capa.campoDescripcion] : null;

  const texto = desc
    ? `<p class="popup-desc">${String(desc).replace(/\n/g, "<br>")}</p>`
    : "";

  return `<article class="popup-ficha${fotos.length ? "" : " sin-imagen"}">
            ${galeriaHtml(fotos, titulo)}
            <div class="popup-texto">
              <h3 class="popup-titulo">${titulo}</h3>
              ${texto}
            </div>
          </article>`;
}

function abrirFicha(fila, capa) {
  const panel = $("#ficha");
  const cont = $("#ficha-cuerpo");

  if (esMovil()) cerrarPanel();

  if (panel.classList.contains("visible")) {
    panel.classList.remove("visible");
    void panel.offsetWidth;
  }

  cont.innerHTML =
    popupHtml(fila, capa) +
    `<div class="ficha-acciones">
       <button class="btn mini" id="ficha-editar">Editar este lugar</button>
     </div>`;
  cont.scrollTop = 0;
  requestAnimationFrame(() => panel.classList.add("visible"));
  activarGaleria(cont);
  const btn = cont.querySelector("#ficha-editar");
  if (btn) btn.addEventListener("click", () => abrirEdicion(fila, capa));
}

function cerrarFicha() {
  $("#ficha").classList.remove("visible");
}

function sorprendeme() {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const conCoords = (estado.datos[capa.id] || []).filter((f) => coordenadasDe(f, capa));
  if (!conCoords.length) return;

  const fila = conCoords[Math.floor(Math.random() * conCoords.length)];
  const c = coordenadasDe(fila, capa);

  cerrarFicha();
  if (!estado.mapa.hasLayer(estado.capas[capa.id])) estado.capas[capa.id].addTo(estado.mapa);

  estado.mapa.flyTo(c, 16, { duration: 1.6, easeLinearity: 0.22 });
  estado.mapa.once("moveend", () => abrirFicha(fila, capa));
  marcarFila(fila.id);
}

function activarGaleria(popupEl) {
  const g = popupEl.querySelector(".galeria");
  if (!g || Number(g.dataset.total) < 2) return;

  const pista = g.querySelector(".foto-pista");
  const total = Number(g.dataset.total);
  const contador = g.querySelector(".foto-contador");
  const puntos = g.querySelectorAll(".foto-puntos span");
  let i = 0;

  const mostrar = (n) => {
    i = (n + total) % total;
    pista.style.transform = `translateX(-${i * 100}%)`;
    if (contador) contador.textContent = `${i + 1} / ${total}`;
    puntos.forEach((p, k) => p.classList.toggle("on", k === i));
  };

  g.querySelector(".prev").addEventListener("click", (e) => { e.preventDefault(); mostrar(i - 1); });
  g.querySelector(".next").addEventListener("click", (e) => { e.preventDefault(); mostrar(i + 1); });
  puntos.forEach((p) => p.addEventListener("click", () => mostrar(Number(p.dataset.i))));
}

function crearMarcador(fila, capa) {
  const coords = coordenadasDe(fila, capa);
  if (!coords) return null;
  const m = L.marker(coords, {
    icon: L.divIcon({
      className: "punto-lugar",
      html: `<span class="punto" style="--pin:${capa.color}"></span>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      tooltipAnchor: [0, -10]
    })
  });
  m.bindTooltip(String(fila[capa.campoEtiqueta] ?? ""), {
    direction: "top",
    className: "tooltip-lugar",
    opacity: 1
  });
  m.on("click", () => {
    marcarFila(fila.id);
    abrirFicha(fila, capa);
  });
  return m;
}

async function cargarCapa(capa) {
  const { data, error } = await db.from(capa.tabla).select("*").order("id", { ascending: true });
  if (error) throw new Error(`${capa.nombre}: ${error.message}`);

  estado.datos[capa.id] = data || [];
  estado.marcadores[capa.id] = {};

  const grupo = L.markerClusterGroup
    ? L.markerClusterGroup({
        maxClusterRadius: 45,
        disableClusteringAtZoom: 16,
        showCoverageOnHover: false,
        spiderfyDistanceMultiplier: 1.4,
        iconCreateFunction: (cluster) =>
          L.divIcon({
            className: "cluster-lugar",
            html: `<div class="cluster" style="--pin:${capa.color}"><span>${cluster.getChildCount()}</span></div>`,
            iconSize: [44, 44]
          })
      })
    : L.layerGroup();

  (data || []).forEach((fila) => {
    const m = crearMarcador(fila, capa);
    if (m) {
      grupo.addLayer(m);
      estado.marcadores[capa.id][fila.id] = m;
    }
  });

  estado.capas[capa.id] = grupo;
  if (capa.visible) grupo.addTo(estado.mapa);
  return data || [];
}

function limitesCapa(capaId) {
  const puntos = Object.values(estado.marcadores[capaId] || {}).map((m) => m.getLatLng());
  return puntos.length ? L.latLngBounds(puntos) : null;
}

function zoomACapa(capaId) {
  const b = limitesCapa(capaId);
  if (b) estado.mapa.fitBounds(b, { padding: [40, 40] });
}

function pintarPanelCapas() {
  const cont = $("#lista-capas");
  cont.innerHTML = "";
  CONFIG.CAPAS.forEach((capa) => {
    const n = (estado.datos[capa.id] || []).length;
    const div = document.createElement("div");
    div.className = "capa";
    div.innerHTML = `
      <input type="checkbox" ${capa.visible ? "checked" : ""} data-capa="${capa.id}">
      <span class="simbolo" style="background:${capa.color}"></span>
      <span class="nombre">${capa.nombre}</span>
      <span class="conteo">${n}</span>
      <button class="zoom" title="Zoom a la capa" data-zoom="${capa.id}">&#9678;</button>`;
    cont.appendChild(div);
  });

  cont.querySelectorAll("input[data-capa]").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const id = e.target.dataset.capa;
      if (e.target.checked) estado.capas[id].addTo(estado.mapa);
      else estado.mapa.removeLayer(estado.capas[id]);
    });
  });
  cont.querySelectorAll("button[data-zoom]").forEach((b) => {
    b.addEventListener("click", () => zoomACapa(b.dataset.zoom));
  });

}

function marcarFila(id) {
  estado.filaSel = id;
  document.querySelectorAll("#tabla-datos tbody tr").forEach((tr) => {
    tr.classList.toggle("sel", tr.dataset.id === String(id));
  });
}

function irA(id) {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const m = estado.marcadores[capa.id][id];
  if (!m) return;
  if (!estado.mapa.hasLayer(estado.capas[capa.id])) estado.capas[capa.id].addTo(estado.mapa);
  estado.mapa.setView(m.getLatLng(), 17);
  const fila = (estado.datos[capa.id] || []).find((f) => f.id === id);
  if (fila) abrirFicha(fila, capa);
  marcarFila(id);
}

function buscar(texto) {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const q = texto.trim().toLowerCase();
  const cont = $("#resultados");
  if (!q) {
    cont.innerHTML = "";
    return;
  }
  const hits = (estado.datos[capa.id] || []).filter((f) =>
    String(f[capa.campoEtiqueta] ?? "").toLowerCase().includes(q)
  );
  cont.innerHTML = hits.length
    ? hits
        .map(
          (f) =>
            `<div class="item" data-id="${f.id}">${f[capa.campoEtiqueta]}
             <span class="coord">${Number(f[capa.campoLat]).toFixed(5)}, ${Number(f[capa.campoLng]).toFixed(5)}</span></div>`
        )
        .join("")
    : `<div class="item">Sin coincidencias</div>`;
  cont.querySelectorAll(".item[data-id]").forEach((el) =>
    el.addEventListener("click", () => irA(Number(el.dataset.id)))
  );
}

function filasOrdenadas() {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const filas = [...(estado.datos[capa.id] || [])];
  const { campo, asc } = estado.orden;
  if (!campo) return filas;
  return filas.sort((a, b) => {
    const va = a[campo], vb = b[campo];
    if (va === vb) return 0;
    const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
    return asc ? r : -r;
  });
}

function pintarTabla() {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const fotoCols = new Set([capa.campoFoto, ...(capa.camposFotoExtra || [])].filter(Boolean));
  const cols = capa.campos
    .filter((c) => c.nombre !== capa.campoGeom && !fotoCols.has(c.nombre))
    .map((c) => c.nombre);
  const filas = filasOrdenadas();

  $("#tabla-titulo").textContent = `${capa.nombre} — ${filas.length} registros`;
  $("#tabla-datos").innerHTML = `
    <thead><tr>${cols.map((c) => `<th data-col="${c}">${c}</th>`).join("")}<th>fotos</th></tr></thead>
    <tbody>${filas
      .map((f) => {
        const fotos = fotosDe(f, capa);
        const celdaFotos = fotos.length
          ? `<td class="celda-fotos">${fotos
              .slice(0, 3)
              .map((u) => `<img class="foto-mini" src="${u}" alt="">`)
              .join("")}${fotos.length > 3 ? `<span class="mas">+${fotos.length - 3}</span>` : ""}</td>`
          : `<td></td>`;
        return `<tr data-id="${f.id}">${cols
          .map((c) => `<td>${f[c] ?? ""}</td>`)
          .join("")}${celdaFotos}</tr>`;
      })
      .join("")}</tbody>`;

  $("#tabla-datos").querySelectorAll("th[data-col]").forEach((th) =>
    th.addEventListener("click", () => {
      const c = th.dataset.col;
      estado.orden = { campo: c, asc: estado.orden.campo === c ? !estado.orden.asc : true };
      pintarTabla();
    })
  );
  $("#tabla-datos").querySelectorAll("tbody tr").forEach((tr) =>
    tr.addEventListener("click", () => irA(Number(tr.dataset.id)))
  );
  if (estado.filaSel !== null) marcarFila(estado.filaSel);
}

function exportarGeoJSON() {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const fc = {
    type: "FeatureCollection",
    name: capa.tabla,
    crs: { type: "name", properties: { name: "urn:ogc:def:crs:OGC:1.3:CRS84" } },
    features: (estado.datos[capa.id] || [])
      .map((f) => {
        const c = coordenadasDe(f, capa);
        if (!c) return null;
        const props = { ...f };
        delete props[capa.campoGeom];
        return { type: "Feature", geometry: { type: "Point", coordinates: [c[1], c[0]] }, properties: props };
      })
      .filter(Boolean)
  };
  descargar(`${capa.tabla}.geojson`, JSON.stringify(fc, null, 2), "application/geo+json");
}

function exportarCSV() {
  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const fotoCols = new Set([capa.campoFoto, ...(capa.camposFotoExtra || [])].filter(Boolean));
  const cols = capa.campos
    .filter((c) => c.nombre !== capa.campoGeom && !fotoCols.has(c.nombre))
    .map((c) => c.nombre);
  const lineas = [[...cols, "fotos"].join(";")];
  filasOrdenadas().forEach((f) =>
    lineas.push([...cols.map((c) => String(f[c] ?? "")), fotosDe(f, capa).join(" | ")].join(";"))
  );
  descargar(`${capa.tabla}.csv`, "\uFEFF" + lineas.join("\r\n"), "text/csv");
}

function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Agregar lugar ---------- */

function avisoForm(texto, tipo) {
  const el = $("#f-aviso");
  el.textContent = texto || "";
  el.className = "modal-aviso" + (texto ? ` visible ${tipo || ""}` : "");
}

function abrirFormulario() {
  $("#modal-agregar").classList.add("visible");
  $("#velo").classList.add("visible");
  $("#f-lugar").focus();
}

function modoNuevo() {
  $("#f-id").value = "";
  $("#modal-titulo").textContent = "Agregar un lugar";
  $("#f-guardar").textContent = "Guardar lugar";
  $("#f-etiqueta-foto").innerHTML = "Fotografías <em>(opcional)</em>";
  $("#f-grupo-actuales").hidden = true;
  $("#f-actuales").innerHTML = "";
  $("#modal-agregar").classList.remove("solo-fotos");
}

function abrirEdicion(fila, capa) {
  limpiarFormulario();
  $("#f-id").value = fila.id;
  $("#modal-titulo").textContent = "Añadir fotografías";
  $("#f-guardar").textContent = "Añadir fotografías";
  $("#f-etiqueta-foto").innerHTML = "Nuevas fotografías";
  $("#modal-agregar").classList.add("solo-fotos");

  $("#f-lugar").value = fila[capa.campoEtiqueta] ?? "";
  $("#f-descripcion").value = (capa.campoDescripcion && fila[capa.campoDescripcion]) || "";
  const c = coordenadasDe(fila, capa);
  if (c) {
    $("#f-lat").value = c[0];
    $("#f-lng").value = c[1];
  }

  const fotos = fotosDe(fila, capa);
  const cont = $("#f-actuales");
  $("#f-grupo-actuales").hidden = fotos.length === 0;
  cont.innerHTML = fotos
    .map((u) => `<figure class="mini" data-url="${u}"><img src="${u}" alt=""></figure>`)
    .join("");

  abrirFormulario();
  $("#f-foto").focus();
}

function cerrarFormulario() {
  $("#modal-agregar").classList.remove("visible");
  $("#velo").classList.remove("visible");
  terminarClicEnMapa();
}

function limpiarFormulario() {
  $("#form-lugar").reset();
  $("#f-preview").innerHTML = "";
  avisoForm("");
}

function iniciarClicEnMapa() {
  estado.eligiendoEnMapa = true;
  $("#modal-agregar").classList.remove("visible");
  $("#velo").classList.remove("visible");
  document.getElementById("mapa").classList.add("eligiendo");
  $("#btn-agregar").textContent = "Haz clic en el mapa...";
}

function terminarClicEnMapa() {
  estado.eligiendoEnMapa = false;
  document.getElementById("mapa").classList.remove("eligiendo");
  $("#btn-agregar").textContent = "+ Agregar lugar";
}

function ubicacionActual() {
  if (!navigator.geolocation) {
    avisoForm("Tu navegador no permite obtener la ubicación.", "error");
    return;
  }
  avisoForm("Buscando tu ubicación...", "info");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      $("#f-lat").value = pos.coords.latitude.toFixed(8);
      $("#f-lng").value = pos.coords.longitude.toFixed(8);
      avisoForm(`Ubicación obtenida (precisión ${Math.round(pos.coords.accuracy)} m).`, "ok");
    },
    (err) => {
      const msg = {
        1: "No diste permiso para acceder a tu ubicación.",
        2: "No se pudo determinar tu ubicación.",
        3: "La búsqueda de ubicación tardó demasiado."
      };
      avisoForm(msg[err.code] || "No se pudo obtener la ubicación.", "error");
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );
}

function nombreArchivo(archivo) {
  const ext = (archivo.name.split(".").pop() || "jpg").toLowerCase();
  const base = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  return `${base}.${ext}`;
}

async function subirFoto(archivo) {
  const ruta = nombreArchivo(archivo);
  const { error } = await db.storage
    .from(CONFIG.BUCKET_FOTOS)
    .upload(ruta, archivo, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(`No se pudo subir la foto: ${error.message}`);

  const { data } = db.storage.from(CONFIG.BUCKET_FOTOS).getPublicUrl(ruta);
  return data.publicUrl;
}

function agregarPuntoAlMapa(fila, capa) {
  const m = crearMarcador(fila, capa);
  if (!m) return null;
  estado.capas[capa.id].addLayer(m);
  estado.marcadores[capa.id][fila.id] = m;
  return m;
}

async function guardarLugar(evento) {
  evento.preventDefault();

  const capa = CONFIG.CAPAS.find((c) => c.id === estado.capaActiva);
  const boton = $("#f-guardar");
  const nombre = $("#f-lugar").value.trim();
  const desc = $("#f-descripcion").value.trim();
  const lat = parseFloat($("#f-lat").value);
  const lng = parseFloat($("#f-lng").value);
  const archivos = Array.from($("#f-foto").files || []);
  const idEdicion = $("#f-id").value ? Number($("#f-id").value) : null;

  if (idEdicion && !archivos.length)
    return avisoForm("Elige al menos una fotografía para añadir.", "error");

  if (!idEdicion) {
    if (!nombre) return avisoForm("Escribe el nombre del lugar.", "error");
    if (isNaN(lat) || isNaN(lng)) return avisoForm("Faltan las coordenadas.", "error");
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180)
      return avisoForm("Las coordenadas están fuera de rango.", "error");
  }

  boton.disabled = true;

  try {
    const conservadas = Array.from(document.querySelectorAll("#f-actuales .mini")).map(
      (f) => f.dataset.url
    );

    const nuevas = [];
    for (let i = 0; i < archivos.length; i++) {
      avisoForm(`Subiendo fotografía ${i + 1} de ${archivos.length}...`, "info");
      nuevas.push(await subirFoto(archivos[i]));
    }

    const todas = [...conservadas, ...nuevas];

    if (idEdicion) {
      avisoForm("Añadiendo las fotografías...", "info");

      const { data, error } = await db
        .from(capa.tabla)
        .update({ [capa.campoFoto]: todas.join(", ") })
        .eq("id", idEdicion)
        .select();
      if (error) throw new Error(error.message);
      if (!data || !data.length)
        throw new Error("No se pudo actualizar (revisa la política UPDATE en Supabase).");

      const fila = data[0];
      const lista = estado.datos[capa.id];
      const pos = lista.findIndex((f) => f.id === idEdicion);
      if (pos >= 0) lista[pos] = fila;

      const anterior = estado.marcadores[capa.id][idEdicion];
      if (anterior) estado.capas[capa.id].removeLayer(anterior);
      const m = agregarPuntoAlMapa(fila, capa);

      pintarTabla();
      cerrarFormulario();
      limpiarFormulario();
      modoNuevo();

      if (m) setTimeout(() => abrirFicha(fila, capa), 300);
      return;
    }

    const registro = {
      [capa.campoEtiqueta]: nombre,
      [capa.campoLat]: lat,
      [capa.campoLng]: lng
    };
    if (capa.campoDescripcion) registro[capa.campoDescripcion] = desc || null;
    if (todas.length) registro[capa.campoFoto] = todas.join(", ");
    avisoForm("Guardando el lugar...", "info");

    const { data, error } = await db.from(capa.tabla).insert(registro).select();
    if (error) throw new Error(error.message);

    const fila = (data && data[0]) || { id: Date.now(), ...registro };
    estado.datos[capa.id].push(fila);

    const m = agregarPuntoAlMapa(fila, capa);
    pintarPanelCapas();
    pintarTabla();

    cerrarFormulario();
    limpiarFormulario();

    if (m) {
      estado.mapa.setView([lat, lng], Math.max(estado.mapa.getZoom(), 16));
      setTimeout(() => abrirFicha(fila, capa), 350);
    }
  } catch (err) {
    avisoForm(err.message, "error");
  } finally {
    boton.disabled = false;
  }
}

function previsualizarFoto(evento) {
  const archivos = Array.from(evento.target.files || []);
  const cont = $("#f-preview");
  cont.innerHTML = "";
  if (!archivos.length) return;

  if (archivos.some((a) => a.size > 8 * 1024 * 1024)) {
    avisoForm("Alguna imagen supera los 8 MB.", "error");
    evento.target.value = "";
    return;
  }

  archivos.forEach((a) => {
    const img = document.createElement("img");
    img.src = URL.createObjectURL(a);
    img.onload = () => URL.revokeObjectURL(img.src);
    cont.appendChild(img);
  });
  avisoForm("");
}

function conectarFormulario() {
  $("#btn-agregar").addEventListener("click", () => {
    if (estado.eligiendoEnMapa) {
      terminarClicEnMapa();
      abrirFormulario();
      return;
    }
    limpiarFormulario();
    modoNuevo();
    abrirFormulario();
  });
  $("#form-cerrar").addEventListener("click", cerrarFormulario);
  $("#f-cancelar").addEventListener("click", () => {
    cerrarFormulario();
    limpiarFormulario();
    modoNuevo();
  });
  $("#velo").addEventListener("click", cerrarFormulario);
  $("#f-geo").addEventListener("click", ubicacionActual);
  $("#f-clic").addEventListener("click", iniciarClicEnMapa);
  $("#f-foto").addEventListener("change", previsualizarFoto);
  $("#form-lugar").addEventListener("submit", guardarLugar);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (estado.eligiendoEnMapa) terminarClicEnMapa();
    else if ($("#modal-agregar").classList.contains("visible")) cerrarFormulario();
    else cerrarFicha();
  });
}

/* ---------- Adaptación móvil ---------- */

function abrirPanel() {
  $("#panel").classList.add("abierto");
  $("#panel").classList.remove("oculto");
}

function cerrarPanel() {
  $("#panel").classList.remove("abierto");
}

function alternarPanel() {
  if (esMovil()) {
    $("#panel").classList.contains("abierto") ? cerrarPanel() : abrirPanel();
  } else {
    $("#panel").classList.toggle("oculto");
  }
}

function cerrarMenuAcciones() {
  $("#acciones").classList.remove("abierto");
  $("#btn-mas").setAttribute("aria-expanded", "false");
}

function alternarMenuAcciones() {
  const abierto = $("#acciones").classList.toggle("abierto");
  $("#btn-mas").setAttribute("aria-expanded", abierto ? "true" : "false");
}

function deslizarParaCerrar(elemento, alCerrar) {
  let y0 = null;
  let dy = 0;

  const zonaValida = (destino) =>
    destino.closest(".asa") ||
    destino.closest(".ficha-cerrar") === null &&
      (destino === elemento || destino.closest(".popup-texto, .seccion h2, .asa"));

  elemento.addEventListener(
    "touchstart",
    (e) => {
      if (!esMovil() || e.touches.length !== 1) return;
      const cuerpo = elemento.querySelector(".ficha-cuerpo, .seccion");
      const arriba = !cuerpo || cuerpo.scrollTop <= 0;
      if (!arriba && !zonaValida(e.target)) return;
      y0 = e.touches[0].clientY;
      dy = 0;
    },
    { passive: true }
  );

  elemento.addEventListener(
    "touchmove",
    (e) => {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) return;
      elemento.classList.add("arrastrando");
      elemento.style.transform = `translateY(${dy}px)`;
    },
    { passive: true }
  );

  const soltar = () => {
    if (y0 === null) return;
    elemento.classList.remove("arrastrando");
    elemento.style.transform = "";
    if (dy > 110) alCerrar();
    y0 = null;
    dy = 0;
  };

  elemento.addEventListener("touchend", soltar);
  elemento.addEventListener("touchcancel", soltar);
}

function conectarMovil() {
  $("#btn-mas").addEventListener("click", (e) => {
    e.stopPropagation();
    alternarMenuAcciones();
  });

  $("#acciones").addEventListener("click", () => {
    if (usaMenuAcciones()) cerrarMenuAcciones();
  });

  document.addEventListener("click", (e) => {
    if (!esMovil()) return;
    if (!e.target.closest("#acciones") && !e.target.closest("#btn-mas")) cerrarMenuAcciones();
    if (
      $("#panel").classList.contains("abierto") &&
      !e.target.closest("#panel") &&
      !e.target.closest("#btn-panel")
    ) {
      cerrarPanel();
    }
  });

  $("#resultados").addEventListener("click", () => {
    if (esMovil()) cerrarPanel();
  });

  deslizarParaCerrar($("#ficha"), cerrarFicha);
  deslizarParaCerrar($("#panel"), cerrarPanel);

  window.addEventListener("resize", () => {
    if (!esMovil()) {
      cerrarMenuAcciones();
      $("#panel").classList.remove("abierto");
    }
    if (estado.mapa) estado.mapa.invalidateSize();
  });

  window.addEventListener("orientationchange", () => {
    setTimeout(() => estado.mapa && estado.mapa.invalidateSize(), 250);
  });
}

function conectarEventos() {
  $("#buscador").addEventListener("input", (e) => buscar(e.target.value));
  $("#btn-panel").addEventListener("click", (e) => {
    e.stopPropagation();
    alternarPanel();
  });
  $("#btn-tabla").addEventListener("click", (e) => {
    $("#tabla-panel").classList.toggle("visible");
    e.currentTarget.classList.toggle("activo");
    estado.mapa.invalidateSize();
  });
  $("#tabla-cerrar").addEventListener("click", () => {
    $("#tabla-panel").classList.remove("visible");
    $("#btn-tabla").classList.remove("activo");
  });
  $("#ficha-cerrar").addEventListener("click", cerrarFicha);
  $("#btn-sorpresa").addEventListener("click", () => {
    cerrarPanel();
    sorprendeme();
  });
  $("#btn-extension").addEventListener("click", () => {
    cerrarFicha();
    cerrarPanel();
    zoomACapa(estado.capaActiva);
  });
}

async function iniciar() {
  iniciarMapa();
  conectarEventos();
  conectarFormulario();
  conectarMovil();
  try {
    for (const capa of CONFIG.CAPAS) await cargarCapa(capa);
    pintarPanelCapas();
    pintarTabla();
    zoomACapa(estado.capaActiva);
    $("#cargando").classList.add("oculto");
  } catch (err) {
    $("#cargando").innerHTML = `<div class="error-box">No se pudo cargar la información.<br>${err.message}</div>`;
  }
}

iniciar();
