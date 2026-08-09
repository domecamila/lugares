const CONFIG = {
  SUPABASE_URL: "https://qtsdvyzdolaovegvrljf.supabase.co",
  SUPABASE_KEY: "sb_publishable_K_fRMttFIV19_easdEuaIw_WePxRRf-",
  PROJECT_ID: "qtsdvyzdolaovegvrljf",
  BUCKET_FOTOS: "lugares",
  VISTA_INICIAL: { centro: [-1.55, -78.75], zoom: 7 },
  CAPAS: [
    {
      id: "lugares",
      nombre: "Lugares",
      tabla: "lugares",
      tipo: "punto",
      campoEtiqueta: "lugar",
      campoLat: "latitud",
      campoLng: "longitud",
      campoGeom: "geom",
      campoFoto: "foto",
      camposFotoExtra: ["fotos", "foto2", "foto3", "foto4"],
      campoDescripcion: "descripcion",
      color: "#e4572e",
      visible: true,
      campos: [
        { nombre: "id", tipo: "int8" },
        { nombre: "lugar", tipo: "text" },
        { nombre: "latitud", tipo: "float8" },
        { nombre: "longitud", tipo: "float8" },
        { nombre: "foto", tipo: "text" },
        { nombre: "descripcion", tipo: "text" },
        { nombre: "geom", tipo: "geometry(Point,4326)" }
      ]
    }
  ],
  MAPAS_BASE: [
    {
      id: "osm",
      nombre: "OpenStreetMap",
      url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      opciones: { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }
    },
    {
      id: "carto",
      nombre: "Carto Claro",
      url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      opciones: { maxZoom: 20, subdomains: "abcd", attribution: "&copy; OpenStreetMap, &copy; CARTO" },
      porDefecto: true
    },
    {
      id: "cartodark",
      nombre: "Carto Oscuro",
      url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      opciones: { maxZoom: 20, subdomains: "abcd", attribution: "&copy; OpenStreetMap, &copy; CARTO" }
    },
    {
      id: "esri",
      nombre: "Satelital (Esri)",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      opciones: { maxZoom: 19, attribution: "&copy; Esri" }
    },
    {
      id: "topo",
      nombre: "Topográfico",
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      opciones: { maxZoom: 17, attribution: "&copy; OpenTopoMap" }
    }
  ]
};
