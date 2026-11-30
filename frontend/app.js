// Live Server (puerto 3000) no tiene la API: se llama a FastAPI en esta computadora.
// En el puerto 8000 y en Render la página y la API salen del mismo sitio.
const API_ORIGIN = window.location.port === "3000" ? "http://127.0.0.1:8000" : "";
const API_URL = `${API_ORIGIN}/api/ejercicios`;
const FEEDBACK_URL = `${API_ORIGIN}/api/feedback`;
const PLAN_URL = `${API_ORIGIN}/api/plan`;
const SESION_URL = `${API_ORIGIN}/api/sesion`;
const CUENTA_URL = `${API_ORIGIN}/api/cuenta`;
const HASH_FICHA = "#ejercicio=";


let paginaActual = 1;
let totalPaginasCatalogo = 1;
let terminoBusqueda = "";
const CLAVE_IDIOMA = "biocinetica-idioma";

function leerIdiomaGuardado() {
    try {
        return localStorage.getItem(CLAVE_IDIOMA) === "EN" ? "EN" : "ES";
    } catch {
        return "ES";
    }
}

function guardarIdioma(valor) {
    try {
        localStorage.setItem(CLAVE_IDIOMA, valor);
    } catch {
        /* el visor vuelve a español si el navegador bloquea el almacenamiento */
    }
}

let idiomaActual = leerIdiomaGuardado();

const CLAVE_PLAN = "biocinetica-plan";
const TOPE_DIAPOSITIVAS = 20;

function planVacio() {
    return {
        abierta: false,
        diaActivo: 0,
        dias: [],
        imagen: "",
        figura: "mujer",
        logo: "",
        paciente: "",
        pacienteInfo: "",
        nombre: "",
        orientacion: "horizontal",
        diapositivas: [],
    };
}

function fotoAltoGuardada(valor) {
    const n = Number(valor);
    return Number.isInteger(n) && n >= 72 && n <= 140 ? n : 96;
}

function ocultosGuardados(valor) {
    const permitidos = ["series", "repeticiones", "peso", "descanso", "nota", "imagenes"];
    const vistos = [];
    String(valor || "").split(",").forEach((parte) => {
        const token = parte.trim();
        if (permitidos.includes(token) && !vistos.includes(token)) vistos.push(token);
    });
    return vistos.join(",");
}

function ejercicioGuardado(item) {
    const id = Number(item && item.id);
    if (!Number.isInteger(id)) return null;
    return {
        id,
        nota: String(item.nota || "").slice(0, 200),
        tituloEs: String(item.tituloEs || ""),
        tituloEn: String(item.tituloEn || ""),
        muscleId: String(item.muscleId || ""),
        imagen: imagenGuardada(item && item.imagen, 180_000),
        series: textoCorto(item && item.series, 20),
        repeticiones: textoCorto(item && item.repeticiones, 20),
        peso: textoCorto(item && item.peso, 30),
        descanso: textoCorto(item && item.descanso, 20),
        diseno: item && item.diseno === "pila" ? "pila" : "fila",
        fotoAlto: fotoAltoGuardada(item && item.fotoAlto),
        ocultos: ocultosGuardados(item && item.ocultos),
    };
}

function diapositivaGuardada(item) {
    if (!item || typeof item !== "object") return null;
    const tipo = item.tipo === "dia" || item.tipo === "ejercicio" ? item.tipo : "libre";
    const dia = Number(item.dia);
    const ejercicioId = Number(item.ejercicioId);
    const texto = (valor, tope) => (
        typeof valor === "string" ? valor.replace(/\r\n/g, "\n").replace(/\r/g, "\n").slice(0, tope) : ""
    );
    return {
        tipo,
        titulo: texto(item.titulo, 80),
        texto: texto(item.texto, 500),
        imagen: imagenGuardada(item.imagen, 180_000),
        dia: Number.isInteger(dia) && dia >= 0 && dia <= 30 ? dia : 0,
        ejercicioId: Number.isInteger(ejercicioId) ? ejercicioId : 0,
    };
}

function diaGuardado(item) {
    const ejercicios = Array.isArray(item && item.ejercicios)
        ? item.ejercicios.map(ejercicioGuardado).filter(Boolean)
        : [];
    const nombre = typeof (item && item.nombre) === "string" ? item.nombre.slice(0, 40) : "";
    return { nombre, ejercicios };
}

function normalizarPlan(dato) {
    if (!dato || typeof dato !== "object") return planVacio();
    let dias = [];
    if (Array.isArray(dato.dias)) {
        dias = dato.dias.map(diaGuardado);
    } else if (Array.isArray(dato.ejercicios) || typeof dato.dia === "string") {
        const uno = diaGuardado({
            nombre: typeof dato.dia === "string" && dato.dia !== "Lunes" ? dato.dia : "",
            ejercicios: dato.ejercicios,
        });
        if (uno.nombre || uno.ejercicios.length) dias = [uno];
    }
    let diaActivo = Number(dato.diaActivo);
    if (!Number.isInteger(diaActivo) || diaActivo < 0 || diaActivo >= dias.length) diaActivo = 0;
    return {
        abierta: Boolean(dato.abierta) && dias.length > 0,
        diaActivo,
        dias,
        imagen: imagenGuardada(dato.imagen),
        figura: dato.figura === "hombre" ? "hombre" : "mujer",
        logo: imagenGuardada(dato.logo, 300_000),
        paciente: textoPlano(dato.paciente, 80),
        pacienteInfo: textoPlano(dato.pacienteInfo, 400),
        nombre: textoCorto(dato.nombre, 80),
        orientacion: dato.orientacion === "vertical" ? "vertical" : "horizontal",
        diapositivas: Array.isArray(dato.diapositivas)
            ? dato.diapositivas.map(diapositivaGuardada).filter(Boolean).slice(0, TOPE_DIAPOSITIVAS)
            : [],
    };
}

function textoPlano(valor, tope) {
    if (typeof valor !== "string") return "";
    return valor.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim().slice(0, tope);
}

function textoCorto(valor, tope) {
    if (typeof valor !== "string") return "";
    return valor.replace(/\s+/g, " ").trim().slice(0, tope);
}

function imagenGuardada(valor, tope = 500_000) {
    return typeof valor === "string"
        && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(valor)
        && valor.length <= tope
        ? valor
        : "";
}

function clavePlanActual() {
    return sesionActual ? `${CLAVE_PLAN}:${sesionActual.id}` : "";
}

function leerPlan() {
    const clave = clavePlanActual();
    if (!clave) return planVacio();
    try {
        const crudo = localStorage.getItem(clave);
        if (!crudo) return planVacio();
        return normalizarPlan(JSON.parse(crudo));
    } catch {
        return planVacio();
    }
}

let planRevision = 0;
let planEnviado = 0;
let planGuardadoTimer = null;
let historialPlan = [];
let historialCursor = -1;
let historialOcupado = false;
let historialSucio = false;

function recordarPlan() {
    if (historialOcupado) return;
    const foto = JSON.stringify(plan);
    if (historialPlan[historialCursor] === foto) return;
    historialPlan = historialPlan.slice(0, historialCursor + 1);
    historialPlan.push(foto);
    if (historialPlan.length > 40) historialPlan.shift();
    historialCursor = historialPlan.length - 1;
    historialSucio = false;
    pintarHistorial();
}

function reiniciarHistorial() {
    historialPlan = [JSON.stringify(plan)];
    historialCursor = 0;
    historialSucio = false;
    pintarHistorial();
}

function pintarHistorial() {
    const deshacer = document.getElementById("plan-deshacer");
    const rehacer = document.getElementById("plan-rehacer");
    if (deshacer) deshacer.disabled = !historialSucio && historialCursor <= 0;
    if (rehacer) rehacer.disabled = historialSucio || historialCursor >= historialPlan.length - 1;
}

function aplicarHistorial() {
    historialOcupado = true;
    plan = normalizarPlan(JSON.parse(historialPlan[historialCursor]));
    guardarPlan();
    pintarPlan();
    historialOcupado = false;
    pintarHistorial();
}

function deshacerPlan() {
    if (historialSucio) {
        historialPlan = historialPlan.slice(0, historialCursor + 1);
        historialPlan.push(JSON.stringify(plan));
        historialSucio = false;
        aplicarHistorial();
        return;
    }
    if (historialCursor <= 0) return;
    historialCursor -= 1;
    aplicarHistorial();
}

function rehacerPlan() {
    if (historialSucio || historialCursor >= historialPlan.length - 1) return;
    historialCursor += 1;
    aplicarHistorial();
}

function anunciarGuardado() {
    const nodo = document.getElementById("plan-guardado");
    if (!nodo) return;
    nodo.textContent = traduccionesUI[idiomaActual].planGuardado;
}

function guardarPlanLocal() {
    const clave = clavePlanActual();
    if (!clave) return;
    try {
        localStorage.setItem(clave, JSON.stringify(plan));
    } catch {
        /* si el navegador bloquea el almacenamiento, el servidor sigue siendo la copia */
    }
}

function guardarPlan() {
    if (!historialOcupado) historialSucio = true;
    guardarPlanLocal();
    anunciarGuardado();
    pintarHistorial();
    if (!sesionActual) return;
    planRevision += 1;
    clearTimeout(planGuardadoTimer);
    const revision = planRevision;
    planGuardadoTimer = setTimeout(() => enviarPlan(revision), 400);
}

async function enviarPlan(revision) {
    if (!sesionActual) return;
    try {
        const respuesta = await fetch(PLAN_URL, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(plan),
        });
        if (respuesta.status === 401) {
            olvidarSesion();
            return;
        }
        if (respuesta.ok && revision === planRevision) planEnviado = revision;
    } catch {
        /* al recargar se reintenta con lo que quedó en este navegador */
    }
}

function aplicarPlanServidor(dato) {
    plan = normalizarPlan(dato);
    reiniciarHistorial();
    planRevision += 1;
    planEnviado = planRevision;
    guardarPlanLocal();
    pintarPlan();
    if (typeof listaEjerciciosActuales !== "undefined") {
        renderizarEjercicios(listaEjerciciosActuales);
    }
}

async function traerPlanServidor() {
    if (!sesionActual) return;
    const revisionAlSalir = planRevision;
    try {
        const respuesta = await fetch(PLAN_URL, { credentials: "include" });
        if (respuesta.status === 401) {
            olvidarSesion();
            return;
        }
        if (!respuesta.ok || planRevision !== revisionAlSalir) return;
        const dato = await respuesta.json();
        if (planRevision !== revisionAlSalir) return;
        if (dato && dato.documento) {
            aplicarPlanServidor(dato.documento);
            return;
        }
        if (plan.dias.length > 0) enviarPlan(planRevision);
    } catch {
        /* sin servidor se queda la copia de este navegador */
    }
}

window.addEventListener("pagehide", () => {
    if (!sesionActual || planRevision === planEnviado) return;
    clearTimeout(planGuardadoTimer);
    const cuerpo = new Blob([JSON.stringify(plan)], { type: "application/json" });
    try {
        navigator.sendBeacon(PLAN_URL, cuerpo);
    } catch {
        /* la copia local queda para el próximo intento */
    }
});

let sesionActual = null;
let plan = planVacio();

function diaActivo() {
    return plan.dias[plan.diaActivo] || null;
}

function nombreVisible(dia, indice) {
    const escrito = dia.nombre.trim();
    if (escrito) return escrito;
    return traduccionesUI[idiomaActual].planDiaN.replace("{n}", String(indice + 1));
}

function nombreDelDiaActivo() {
    const dia = diaActivo();
    return dia ? nombreVisible(dia, plan.diaActivo) : "";
}

function musculosDelPlan() {
    const dia = diaActivo();
    return new Set(dia ? dia.ejercicios.map((item) => item.muscleId).filter(Boolean) : []);
}

function nombresMusculosDelPlan() {
    const dia = diaActivo();
    const vistos = [];
    if (dia) {
        dia.ejercicios.forEach((item) => {
            if (item.muscleId && !vistos.includes(item.muscleId)) vistos.push(item.muscleId);
        });
    }
    return vistos.map((id) => {
        const zona = ZONAS.find((item) => item.id === id);
        return zona ? (idiomaActual === "ES" ? zona.es : zona.en) : id;
    });
}

function tituloGuardado(item) {
    const propio = idiomaActual === "ES" ? item.tituloEs : item.tituloEn;
    const respaldo = idiomaActual === "ES" ? item.tituloEn : item.tituloEs;
    return propio || respaldo || `#${item.id}`;
}

function estaEnDiaActivo(id) {
    const dia = diaActivo();
    return Boolean(dia && dia.ejercicios.some((item) => item.id === id));
}

function asegurarDia() {
    if (diaActivo()) return;
    plan.dias.push({ nombre: "", ejercicios: [] });
    plan.diaActivo = 0;
    plan.abierta = true;
}

function cerrarCuenta() {
    const panel = document.getElementById("cuenta-panel");
    if (panel && panel.open) panel.close();
}

function modoCuenta(crear) {
    const acceso = document.getElementById("cuenta-form");
    const registro = document.getElementById("cuenta-registro");
    const titulo = document.getElementById("cuenta-titulo");
    const ayuda = document.querySelector("#cuenta-panel .cuenta-ayuda");
    const textos = traduccionesUI[idiomaActual];
    if (acceso) acceso.hidden = crear;
    if (registro) registro.hidden = !crear;
    if (titulo) {
        titulo.setAttribute("data-i18n", crear ? "cuentaTituloCrear" : "cuentaTitulo");
        titulo.textContent = crear ? textos.cuentaTituloCrear : textos.cuentaTitulo;
    }
    if (ayuda) {
        ayuda.setAttribute("data-i18n", crear ? "cuentaAyudaCrear" : "cuentaAyuda");
        ayuda.textContent = crear ? textos.cuentaAyudaCrear : textos.cuentaAyuda;
    }
    document.querySelectorAll("#cuenta-panel .cuenta-error").forEach((nodo) => {
        nodo.textContent = "";
    });
    if (crear) {
        const origen = document.getElementById("cuenta-usuario");
        const destino = document.getElementById("cuenta-nuevo");
        if (origen && destino && !destino.value.trim()) destino.value = origen.value;
    }
    const panel = document.getElementById("cuenta-panel");
    const foco = document.getElementById(crear ? "cuenta-nuevo" : "cuenta-usuario");
    if (panel && panel.open && foco) foco.focus();
}

function pedirCuenta() {
    const panel = document.getElementById("cuenta-panel");
    if (!panel || panel.open) return;
    modoCuenta(false);
    panel.showModal();
    const usuario = document.getElementById("cuenta-usuario");
    if (usuario) usuario.focus();
}

function agregarAlPlan(ej) {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    const id = idEjercicio(ej);
    if (id == null) return;
    asegurarDia();
    const dia = diaActivo();
    if (dia.ejercicios.some((item) => item.id === id)) return;
    recordarPlan();
    dia.ejercicios.push({
        id,
        nota: "",
        tituloEs: ej.TITLE_ES || "",
        tituloEn: ej.TITLE_EN || "",
        muscleId: ej.MUSCLE_ID || "",
        imagen: "",
        series: "",
        repeticiones: "",
        peso: "",
        descanso: "",
    });
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function nuevoIdPropio() {
    let menor = 0;
    plan.dias.forEach((dia) => {
        dia.ejercicios.forEach((item) => {
            if (item.id < menor) menor = item.id;
        });
    });
    return menor - 1;
}

function agregarEjercicioPropio(titulo, muscleId) {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    const nombre = textoPlano(titulo, 80);
    if (!nombre) return;
    asegurarDia();
    const dia = diaActivo();
    if (!dia || dia.ejercicios.length >= 80) return;
    recordarPlan();
    dia.ejercicios.push({
        id: nuevoIdPropio(),
        nota: "",
        tituloEs: nombre,
        tituloEn: nombre,
        muscleId: muscleId || "",
        imagen: "",
        series: "",
        repeticiones: "",
        peso: "",
        descanso: "",
    });
    guardarPlan();
    pintarPlan();
}

function quitarDelPlan(indice) {
    const dia = diaActivo();
    if (!dia || !dia.ejercicios[indice]) return;
    recordarPlan();
    const id = dia.ejercicios[indice].id;
    dia.ejercicios.splice(indice, 1);
    if (bloqueSeleccionado && bloqueSeleccionado.dia === plan.diaActivo) {
        if (bloqueSeleccionado.ej === indice) bloqueSeleccionado = null;
        else if (bloqueSeleccionado.ej > indice) bloqueSeleccionado.ej -= 1;
    }
    asegurarDiapositivas();
    plan.diapositivas = plan.diapositivas.filter((slide) => !(
        slide.tipo === "ejercicio" && slide.dia === plan.diaActivo && slide.ejercicioId === id
    ));
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function moverEnPlan(indice, delta) {
    const dia = diaActivo();
    if (!dia) return;
    const destino = indice + delta;
    if (destino < 0 || destino >= dia.ejercicios.length) return;
    recordarPlan();
    const [item] = dia.ejercicios.splice(indice, 1);
    dia.ejercicios.splice(destino, 0, item);
    if (bloqueSeleccionado && bloqueSeleccionado.dia === plan.diaActivo && bloqueSeleccionado.ej === indice) {
        bloqueSeleccionado = { dia: plan.diaActivo, ej: destino };
    }
    guardarPlan();
    pintarPlan();
}

function crearRutina() {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    if (plan.dias.length === 0) {
        plan.dias.push({ nombre: "", ejercicios: [] });
        plan.diaActivo = 0;
    }
    plan.abierta = true;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
    abrirPlan();
}

function abrirPlan() {
    const panel = document.getElementById("plan-panel");
    if (!panel || panel.open) return;
    reiniciarHistorial();
    panel.showModal();
    const nombre = document.getElementById("plan-entrenamiento");
    if (nombre) nombre.focus();
}

function cerrarPlan() {
    cerrarElegir();
    const panel = document.getElementById("plan-panel");
    if (panel && panel.open) panel.close();
}

let eligiendo = false;
let anclasElegir = [];

function abrirElegir() {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    abrirPanelLateral();
    const destino = document.getElementById("plan-elegir-filtros");
    if (!destino) return;
    eligiendo = true;
    if (anclasElegir.length === 0) {
        ["body-board", "catalogo-equipo", "catalogo-busqueda"].forEach((id) => {
            const nodo = document.getElementById(id);
            if (!nodo || !nodo.parentNode) return;
            const marca = document.createComment("ancla-elegir");
            nodo.parentNode.insertBefore(marca, nodo);
            anclasElegir.push({ nodo, marca });
            destino.append(nodo);
        });
    }
    sincronizarVistaPlan();
    cargarEjercicios(1);
    const buscar = document.getElementById("hud-search-input");
    if (buscar) buscar.focus();
}

function cerrarElegir() {
    if (!eligiendo && anclasElegir.length === 0) return;
    eligiendo = false;
    anclasElegir.forEach(({ nodo, marca }) => {
        if (marca.parentNode) {
            marca.parentNode.insertBefore(nodo, marca);
            marca.remove();
        }
    });
    anclasElegir = [];
    sincronizarVistaPlan();
}

function sincronizarVistaPlan() {
    const t = traduccionesUI[idiomaActual];
    const titulo = document.getElementById("plan-titulo");
    const volver = document.getElementById("plan-volver");
    const otro = document.getElementById("plan-agregar-dia");
    const rutina = document.getElementById("plan-rutina");
    const elegir = document.getElementById("plan-elegir");
    if (titulo) {
        titulo.dataset.i18n = eligiendo ? "planAgregarEjercicio" : "planTitulo";
        titulo.textContent = eligiendo ? t.planAgregarEjercicio : t.planTitulo;
    }
    if (volver) volver.hidden = !eligiendo;
    if (otro) otro.hidden = eligiendo;
    if (elegir) elegir.hidden = !eligiendo;
    const editor = document.getElementById("plan-dia-editor");
    if (editor) editor.hidden = eligiendo;
    const panel = document.getElementById("plan-panel");
    if (panel) {
        panel.classList.toggle("is-eligiendo", eligiendo);
        if (eligiendo && pantallaEstrecha()) panel.classList.add("is-capa-riel");
    }
    if (eligiendo) {
        mostrarSeccion("ejercicios");
        pintarListaElegir(false);
    }
}

function pintarListaElegir(error) {
    if (!eligiendo) return;
    const lista = document.getElementById("plan-elegir-lista");
    const estado = document.getElementById("plan-elegir-estado");
    const paginas = document.getElementById("plan-elegir-paginas");
    if (!lista || !estado || !paginas) return;
    const t = traduccionesUI[idiomaActual];
    lista.replaceChildren();
    paginas.replaceChildren();
    if (error) {
        estado.hidden = false;
        estado.textContent = t.errorConexion;
        return;
    }
    if (listaEjerciciosActuales.length === 0) {
        estado.hidden = false;
        estado.textContent = t.sinResultados;
        return;
    }
    estado.hidden = true;
    listaEjerciciosActuales.forEach((ej) => {
        const id = idEjercicio(ej);
        const ya = id != null && estaEnDiaActivo(id);
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "plan-opcion";
        boton.disabled = ya || id == null;
        const titulo = pick(ej, "TITLE") || "Ejercicio";
        boton.textContent = ya
            ? `${titulo} · ${t.planYa.replace("{dia}", nombreDelDiaActivo())}`
            : titulo;
        if (!ya && id != null) {
            boton.addEventListener("click", () => {
                agregarAlPlan(ej);
                if (estaEnDiaActivo(id)) cerrarElegir();
            });
        }
        lista.append(boton);
    });
    if (totalPaginasCatalogo > 1) {
        if (paginaActual > 1) paginas.append(crearBotonPagina("«", paginaActual - 1));
        paginas.append(crearBotonPagina(String(paginaActual), paginaActual, true));
        if (paginaActual < totalPaginasCatalogo) paginas.append(crearBotonPagina("»", paginaActual + 1));
    }
}

function agregarDia() {
    recordarPlan();
    plan.dias.push({ nombre: "", ejercicios: [] });
    plan.diaActivo = plan.dias.length - 1;
    plan.abierta = true;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function quitarDia(indice) {
    recordarPlan();
    asegurarDiapositivas();
    plan.diapositivas = plan.diapositivas.flatMap((slide) => {
        if (slide.tipo !== "dia" && slide.tipo !== "ejercicio") return [slide];
        if (slide.dia === indice) return [];
        if (slide.dia > indice) return [{ ...slide, dia: slide.dia - 1 }];
        return [slide];
    });
    plan.dias.splice(indice, 1);
    if (plan.diaActivo >= plan.dias.length) plan.diaActivo = Math.max(0, plan.dias.length - 1);
    if (plan.dias.length === 0) plan.abierta = false;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function elegirDia(indice) {
    plan.diaActivo = indice;
    plan.abierta = true;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
    const seccion = document.querySelector(`#plan-hoja .plan-dia-seccion[data-dia="${indice}"]`);
    if (seccion) seccion.scrollIntoView({ behavior: "smooth", block: "start" });
}

function intercambiarDiaSlides(a, b) {
    asegurarDiapositivas();
    plan.diapositivas.forEach((slide) => {
        if (slide.tipo !== "dia" && slide.tipo !== "ejercicio") return;
        if (slide.dia === a) slide.dia = b;
        else if (slide.dia === b) slide.dia = a;
    });
}

function moverDia(indice, delta) {
    const destino = indice + delta;
    if (destino < 0 || destino >= plan.dias.length) return;
    recordarPlan();
    intercambiarDiaSlides(indice, destino);
    const [dia] = plan.dias.splice(indice, 1);
    plan.dias.splice(destino, 0, dia);
    plan.diaActivo = destino;
    bloqueSeleccionado = null;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function duplicarDia(indice) {
    const dia = plan.dias[indice];
    if (!dia || plan.dias.length >= 31) return;
    recordarPlan();
    asegurarDiapositivas();
    plan.diapositivas.forEach((slide) => {
        if ((slide.tipo === "dia" || slide.tipo === "ejercicio") && slide.dia > indice) slide.dia += 1;
    });
    plan.dias.splice(indice + 1, 0, JSON.parse(JSON.stringify(dia)));
    plan.diaActivo = indice + 1;
    plan.abierta = true;
    bloqueSeleccionado = null;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function marcarMusculosDelPlan() {
    const activos = musculosDelPlan();
    document.querySelectorAll("[data-muscle]").forEach((el) => {
        el.classList.toggle("en-plan", activos.has(el.getAttribute("data-muscle")));
    });
}

function pintarMenuDias() {
    pintarDiasEn(document.getElementById("plan-dias"));
}

function pintarDiasEn(caja) {
    if (!caja) return;
    caja.replaceChildren();
    plan.dias.forEach((dia, indice) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "hud-menu__dia";
        boton.dataset.diaIndice = String(indice);
        const activo = indice === plan.diaActivo;
        boton.classList.toggle("is-active", activo);
        boton.setAttribute("aria-pressed", String(activo));
        boton.textContent = nombreVisible(dia, indice);
        boton.addEventListener("click", () => elegirDia(indice));
        caja.append(boton);
    });
}

function refrescarNombreDia() {
    const dia = diaActivo();
    if (!dia) return;
    document.querySelectorAll(`.hud-menu__dia[data-dia-indice="${plan.diaActivo}"]`).forEach((boton) => {
        boton.textContent = nombreVisible(dia, plan.diaActivo);
    });
    pintarHoja();
}

let hojaAmpliada = false;
let hojaToken = 0;

function nombreEntrenamiento() {
    return textoCorto(plan.nombre, 80) || traduccionesUI[idiomaActual].planTitulo;
}

function cargaVisible(item) {
    const t = traduccionesUI[idiomaActual];
    return [
        [t.planSeries, textoCorto(item.series, 20)],
        [t.planRepeticiones, textoCorto(item.repeticiones, 20)],
        [t.planPeso, textoCorto(item.peso, 30)],
        [t.planDescanso, textoCorto(item.descanso, 20)],
    ].filter((par) => par[1]).map((par) => `${par[0]} ${par[1]}`).join(" · ");
}

function escribirNombreRutina(origen) {
    const valor = origen.value.slice(0, 80);
    plan.nombre = valor;
    document.querySelectorAll(".js-nombre-rutina").forEach((nodo) => {
        if (nodo !== origen) nodo.value = valor;
    });
    document.querySelectorAll(".plan-hoja-pie-nombre").forEach((nodo) => {
        nodo.textContent = nombreEntrenamiento();
    });
    guardarPlan();
}

function campoHoja(item, clave, tope, etiqueta) {
    const input = document.createElement("input");
    input.className = "plan-hoja-input";
    input.type = "text";
    input.maxLength = tope;
    input.dataset.clave = clave;
    input.value = item[clave] || "";
    input.placeholder = "—";
    input.setAttribute("aria-label", `${etiqueta}: ${tituloGuardado(item)}`);
    input.addEventListener("focus", recordarPlan);
    input.addEventListener("input", () => {
        item[clave] = input.value.slice(0, tope);
        const panel = document.querySelector(`#plan-propiedades [data-clave="${clave}"]`);
        if (panel && panel !== input && document.activeElement !== panel) panel.value = item[clave];
        guardarPlan();
    });
    return input;
}

function escribirPaciente(origen) {
    plan.paciente = origen.value.slice(0, 80);
    document.querySelectorAll(".js-paciente").forEach((nodo) => {
        if (nodo !== origen) nodo.value = plan.paciente;
    });
    guardarPlan();
}

function escribirObjetivo(origen) {
    plan.pacienteInfo = origen.value.slice(0, 400);
    document.querySelectorAll(".js-paciente-info").forEach((nodo) => {
        if (nodo !== origen) nodo.value = plan.pacienteInfo;
    });
    guardarPlan();
}

function escribirTituloEjercicio(item, origen) {
    const valor = origen.value.slice(0, 300);
    if (idiomaActual === "ES") item.tituloEs = valor;
    else item.tituloEn = valor;
    document.querySelectorAll(".js-titulo-ejercicio").forEach((nodo) => {
        if (nodo !== origen && nodo.dataset.dia === origen.dataset.dia && nodo.dataset.ej === origen.dataset.ej) {
            nodo.value = valor;
        }
    });
    guardarPlan();
}

function moverEnDia(diaIndice, indice, delta) {
    plan.diaActivo = diaIndice;
    moverEnPlan(indice, delta);
}

function duplicarEnDia(diaIndice, indice) {
    const dia = plan.dias[diaIndice];
    const item = dia && dia.ejercicios[indice];
    if (!item || dia.ejercicios.length >= 80) return;
    recordarPlan();
    plan.diaActivo = diaIndice;
    dia.ejercicios.splice(indice + 1, 0, JSON.parse(JSON.stringify(item)));
    bloqueSeleccionado = { dia: diaIndice, ej: indice + 1 };
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function reordenarEnDia(diaIndice, desde, hasta) {
    const dia = plan.dias[diaIndice];
    if (!dia || desde === hasta || desde < 0 || hasta < 0 || hasta >= dia.ejercicios.length) return;
    recordarPlan();
    plan.diaActivo = diaIndice;
    const [item] = dia.ejercicios.splice(desde, 1);
    dia.ejercicios.splice(hasta, 0, item);
    if (bloqueSeleccionado && bloqueSeleccionado.dia === diaIndice && bloqueSeleccionado.ej === desde) {
        bloqueSeleccionado = { dia: diaIndice, ej: hasta };
    }
    guardarPlan();
    pintarPlan();
}

let bloqueSeleccionado = null;
let pestañaPropiedad = "general";
let paginaVista = 0;

function pantallaEstrecha() {
    return window.matchMedia("(max-width: 980px)").matches;
}

function seleccionarBloque(fila) {
    document.querySelectorAll(".plan-hoja-ejercicio.is-seleccionado").forEach((nodo) => {
        nodo.classList.remove("is-seleccionado");
    });
    fila.classList.add("is-seleccionado");
    bloqueSeleccionado = { dia: Number(fila.dataset.dia), ej: Number(fila.dataset.ej) };
    const panel = document.getElementById("plan-panel");
    if (panel) {
        panel.classList.remove("is-props-cerrado");
        if (pantallaEstrecha()) panel.classList.add("is-capa-props");
    }
    pintarPropiedades();
}

function limpiarSeleccion() {
    bloqueSeleccionado = null;
    document.querySelectorAll(".plan-hoja-ejercicio.is-seleccionado").forEach((nodo) => {
        nodo.classList.remove("is-seleccionado");
    });
    pintarPropiedades();
}

function iconoAccion(etiqueta, camino, alClick, peligro) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = peligro ? "plan-icono plan-icono--peligro" : "plan-icono";
    boton.setAttribute("aria-label", etiqueta);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "plan-svg");
    svg.setAttribute("aria-hidden", "true");
    const trazo = document.createElementNS("http://www.w3.org/2000/svg", "path");
    trazo.setAttribute("d", camino);
    svg.append(trazo);
    boton.append(svg);
    boton.addEventListener("click", (evento) => {
        evento.stopPropagation();
        alClick();
    });
    return boton;
}

function aspectoTarjeta(fila, item) {
    fila.classList.toggle("is-pila", item.diseno === "pila");
    const ocultos = new Set(ocultosGuardados(item.ocultos).split(",").filter(Boolean));
    ["series", "repeticiones", "peso", "descanso", "nota", "imagenes"].forEach((clave) => {
        fila.classList.toggle(`is-sin-${clave}`, ocultos.has(clave));
    });
    fila.style.setProperty("--foto-alto", `${fotoAltoGuardada(item.fotoAlto)}px`);
}

function pillCarga(item, clave, tope, etiqueta) {
    const caja = document.createElement("label");
    caja.className = `plan-pill plan-pill--${clave}`;
    const nombre = document.createElement("span");
    nombre.className = "plan-pill__nombre";
    nombre.textContent = etiqueta;
    caja.append(nombre, campoHoja(item, clave, tope, etiqueta));
    return caja;
}

function filaHoja(item, diaIndice, ejercicioIndice) {
    const t = traduccionesUI[idiomaActual];
    const fila = document.createElement("li");
    fila.className = "plan-hoja-ejercicio plan-tarjeta";
    fila.dataset.dia = String(diaIndice);
    fila.dataset.ej = String(ejercicioIndice);
    aspectoTarjeta(fila, item);
    fila.addEventListener("click", () => seleccionarBloque(fila));
    const cabeza = document.createElement("div");
    cabeza.className = "plan-tarjeta__cabeza";
    const asa = document.createElement("button");
    asa.type = "button";
    asa.className = "plan-asa";
    asa.draggable = true;
    asa.textContent = "⋮⋮";
    asa.setAttribute("aria-label", t.planMover);
    asa.addEventListener("dragstart", (evento) => {
        evento.dataTransfer.setData("text/plain", `${diaIndice}:${ejercicioIndice}`);
        evento.dataTransfer.effectAllowed = "move";
    });
    const titulo = document.createElement("input");
    titulo.className = "plan-hoja-input plan-tarjeta__titulo js-titulo-ejercicio";
    titulo.type = "text";
    titulo.maxLength = 300;
    titulo.dataset.dia = String(diaIndice);
    titulo.dataset.ej = String(ejercicioIndice);
    titulo.value = tituloGuardado(item);
    titulo.setAttribute("aria-label", t.planNombreEjercicio);
    titulo.addEventListener("focus", () => {
        seleccionarBloque(fila);
        recordarPlan();
    });
    titulo.addEventListener("input", () => escribirTituloEjercicio(item, titulo));
    const acciones = document.createElement("div");
    acciones.className = "plan-bloque__acciones plan-tarjeta__acciones";
    const total = plan.dias[diaIndice] ? plan.dias[diaIndice].ejercicios.length : 0;
    const mas = document.createElement("details");
    mas.className = "plan-mas";
    const resumen = document.createElement("summary");
    resumen.className = "plan-icono";
    resumen.setAttribute("aria-label", t.planMas);
    resumen.textContent = "⋯";
    const menu = document.createElement("div");
    menu.className = "plan-mas__menu";
    menu.append(
        botonPlan(t.planSubir, ejercicioIndice === 0, () => moverEnDia(diaIndice, ejercicioIndice, -1)),
        botonPlan(t.planBajar, ejercicioIndice === total - 1, () => moverEnDia(diaIndice, ejercicioIndice, 1)),
    );
    mas.append(resumen, menu);
    acciones.append(
        iconoAccion(t.planDuplicar, "M8 8h9v9M8 8l8 8M6 16H5a1 1 0 0 1-1-1V5h10v1", () => duplicarEnDia(diaIndice, ejercicioIndice), false),
        iconoAccion(t.planEliminar, "M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12", () => {
            plan.diaActivo = diaIndice;
            quitarDelPlan(ejercicioIndice);
        }, true),
        mas,
    );
    cabeza.append(asa, titulo, acciones);
    const cuerpo = document.createElement("div");
    cuerpo.className = "plan-tarjeta__cuerpo";
    const fotos = document.createElement("div");
    fotos.className = "plan-hoja-fotos";
    if (!item.imagen) {
        const atlas = document.createElement("div");
        atlas.className = "plan-hoja-atlas";
        atlas.dataset.dia = String(diaIndice);
        atlas.dataset.ej = String(ejercicioIndice);
        fotos.append(atlas);
    } else {
        const img = document.createElement("img");
        img.src = item.imagen;
        img.alt = t.planTuImagen;
        img.addEventListener("click", () => {
            const archivo = fotos.querySelector("input[type=file]");
            if (archivo) archivo.click();
        });
        fotos.append(img);
    }
    const etiqueta = document.createElement("label");
    etiqueta.className = "plan-subir";
    const archivo = document.createElement("input");
    archivo.type = "file";
    archivo.accept = "image/jpeg,image/png,image/webp,image/gif";
    archivo.setAttribute("aria-label", `${t.planSubirImagen}: ${tituloGuardado(item)}`);
    const texto = document.createElement("span");
    texto.textContent = t.planSubirImagen;
    etiqueta.append(archivo, texto);
    archivo.addEventListener("change", (evento) => {
        plan.diaActivo = diaIndice;
        elegirImagenEjercicio(evento, ejercicioIndice);
    });
    fotos.append(etiqueta);
    const datos = document.createElement("div");
    datos.className = "plan-tarjeta__datos";
    const carga = document.createElement("div");
    carga.className = "plan-hoja-carga";
    carga.append(
        pillCarga(item, "series", 20, t.planSeries),
        pillCarga(item, "repeticiones", 20, t.planRepeticiones),
        pillCarga(item, "peso", 30, t.planPeso),
        pillCarga(item, "descanso", 20, t.planDescanso),
    );
    const notaCaja = document.createElement("label");
    notaCaja.className = "plan-tarjeta__nota";
    const notaNombre = document.createElement("span");
    notaNombre.textContent = t.planObservaciones;
    const nota = document.createElement("textarea");
    nota.className = "plan-hoja-input plan-hoja-nota-input js-nota-ejercicio";
    nota.rows = 2;
    nota.maxLength = 200;
    nota.dataset.dia = String(diaIndice);
    nota.dataset.ej = String(ejercicioIndice);
    nota.value = item.nota || "";
    nota.placeholder = t.planObservacionesPh || t.planObservaciones;
    nota.setAttribute("aria-label", `${t.planObservaciones}: ${tituloGuardado(item)}`);
    nota.addEventListener("focus", () => {
        seleccionarBloque(fila);
        recordarPlan();
    });
    nota.addEventListener("input", () => {
        item.nota = nota.value.slice(0, 200);
        const panel = document.querySelector("#plan-propiedades .js-nota-panel");
        if (panel && document.activeElement !== panel) panel.value = item.nota;
        guardarPlan();
    });
    notaCaja.append(notaNombre, nota);
    datos.append(carga, notaCaja);
    cuerpo.append(fotos, datos);
    fila.addEventListener("dragover", (evento) => {
        evento.preventDefault();
        evento.dataTransfer.dropEffect = "move";
    });
    fila.addEventListener("drop", (evento) => {
        evento.preventDefault();
        const crudo = evento.dataTransfer.getData("text/plain");
        const [origenDia, origenEj] = crudo.split(":").map(Number);
        if (origenDia !== diaIndice || !Number.isInteger(origenEj)) return;
        reordenarEnDia(diaIndice, origenEj, ejercicioIndice);
    });
    fila.append(cabeza, cuerpo);
    return fila;
}

function refrescarTextoHoja(diaIndice, ejercicioIndice) {
    const dia = plan.dias[diaIndice];
    const item = dia && dia.ejercicios[ejercicioIndice];
    const fila = document.querySelector(
        `#plan-hoja .plan-hoja-ejercicio[data-dia="${diaIndice}"][data-ej="${ejercicioIndice}"]`,
    );
    if (!item || !fila) {
        pintarHoja();
        return;
    }
    const titulo = fila.querySelector("strong");
    let meta = fila.querySelector(".plan-hoja-meta");
    const carga = cargaVisible(item);
    if (carga) {
        if (!meta) {
            meta = document.createElement("p");
            meta.className = "plan-hoja-meta";
            titulo.after(meta);
        }
        meta.textContent = carga;
    } else if (meta) {
        meta.remove();
    }
    const ancla = fila.querySelector(".plan-hoja-meta") || titulo;
    let notaNodo = fila.querySelector(".plan-hoja-nota");
    const nota = String(item.nota || "").trim();
    if (nota) {
        if (!notaNodo) {
            notaNodo = document.createElement("p");
            notaNodo.className = "plan-hoja-nota";
            ancla.after(notaNodo);
        }
        notaNodo.textContent = nota;
    } else if (notaNodo) {
        notaNodo.remove();
    }
}

function campoCarga(item, diaIndice, ejercicioIndice, clave, tope, etiqueta) {
    const input = document.createElement("input");
    input.className = "plan-input plan-carga";
    input.type = "text";
    input.maxLength = tope;
    input.value = item[clave] || "";
    input.placeholder = etiqueta;
    input.setAttribute("aria-label", `${etiqueta}: ${tituloGuardado(item)}`);
    input.addEventListener("input", () => {
        item[clave] = input.value.slice(0, tope);
        guardarPlan();
        refrescarTextoHoja(diaIndice, ejercicioIndice);
    });
    return input;
}

function paginaHoja(dia, indice) {
    const t = traduccionesUI[idiomaActual];
    const seccion = document.createElement("section");
    seccion.className = "plan-dia-seccion";
    seccion.dataset.dia = String(indice);
    seccion.classList.toggle("is-activa", indice === plan.diaActivo);
    const linea = document.createElement("div");
    linea.className = "plan-dia-linea";
    const diaTitulo = document.createElement("input");
    diaTitulo.className = "plan-hoja-input plan-hoja-dia";
    diaTitulo.dataset.dia = String(indice);
    diaTitulo.type = "text";
    diaTitulo.maxLength = 40;
    diaTitulo.value = dia.nombre;
    diaTitulo.placeholder = t.planDiaN.replace("{n}", String(indice + 1));
    diaTitulo.setAttribute("aria-label", t.planNombre);
    diaTitulo.addEventListener("focus", () => {
        plan.diaActivo = indice;
        recordarPlan();
        document.querySelectorAll("#plan-hoja .plan-dia-seccion").forEach((nodo) => {
            nodo.classList.toggle("is-activa", nodo.dataset.dia === String(indice));
        });
    });
    diaTitulo.addEventListener("input", () => {
        dia.nombre = diaTitulo.value.slice(0, 40);
        plan.diaActivo = indice;
        guardarPlan();
        document.querySelectorAll(`.hud-menu__dia[data-dia-indice="${indice}"]`).forEach((boton) => {
            boton.textContent = nombreVisible(dia, indice);
        });
        const lado = document.querySelector("#plan-dias-acciones .js-nombre-dia");
        if (lado && document.activeElement !== lado) lado.value = dia.nombre;
    });
    linea.append(diaTitulo);
    const lista = document.createElement("ol");
    lista.className = "plan-hoja-lista";
    dia.ejercicios.forEach((item, ejercicioIndice) => {
        lista.append(filaHoja(item, indice, ejercicioIndice));
    });
    seccion.append(linea, lista);
    if (indice === plan.diaActivo) {
        const sumar = document.createElement("button");
        sumar.type = "button";
        sumar.className = "plan-sumar-linea";
        sumar.textContent = t.planAgregarEjercicio;
        sumar.addEventListener("click", () => {
            plan.diaActivo = indice;
            mostrarSeccion("ejercicios");
            abrirElegir();
        });
        seccion.append(sumar);
    }
    return seccion;
}

function marcaOficial() {
    const marca = document.createElement("div");
    marca.className = "plan-marca-oficial";
    const icono = document.createElement("img");
    icono.src = "/logo.png";
    icono.alt = "";
    const texto = document.createElement("span");
    texto.textContent = "BIOCINÉTICA";
    marca.append(icono, texto);
    return marca;
}

function fichaHoja(clase, etiqueta, control) {
    const caja = document.createElement("label");
    caja.className = `plan-ficha ${clase}`;
    const nombre = document.createElement("span");
    nombre.textContent = etiqueta;
    caja.append(nombre, control);
    return caja;
}

function documentoHoja() {
    const t = traduccionesUI[idiomaActual];
    const pagina = document.createElement("article");
    pagina.className = "plan-hoja-pagina plan-hoja-documento";
    pagina.addEventListener("click", (evento) => {
        if (!evento.target.closest(".plan-hoja-ejercicio")) limpiarSeleccion();
    });
    const cabeza = document.createElement("header");
    cabeza.className = "plan-hoja-pagina__cabeza";
    const logo = document.createElement(plan.logo ? "img" : "button");
    logo.className = plan.logo ? "plan-hoja-logo" : "plan-accion plan-hoja-logo-btn";
    if (plan.logo) {
        logo.src = plan.logo;
        logo.alt = t.planLogo;
    } else {
        logo.type = "button";
        logo.textContent = t.planSubirLogo;
    }
    logo.addEventListener("click", () => {
        const archivo = document.getElementById("plan-logo-archivo");
        if (archivo) archivo.click();
    });
    cabeza.append(logo, marcaOficial());
    const nombre = document.createElement("input");
    nombre.className = "plan-hoja-input plan-hoja-nombre js-nombre-rutina";
    nombre.type = "text";
    nombre.maxLength = 80;
    nombre.value = plan.nombre || "";
    nombre.placeholder = t.planTitulo;
    nombre.setAttribute("aria-label", t.planNombreRutina);
    nombre.addEventListener("focus", recordarPlan);
    nombre.addEventListener("input", () => escribirNombreRutina(nombre));
    const paciente = document.createElement("input");
    paciente.className = "plan-hoja-input plan-hoja-paciente js-paciente";
    paciente.type = "text";
    paciente.maxLength = 80;
    paciente.value = plan.paciente || "";
    paciente.placeholder = t.planPacientePh;
    paciente.setAttribute("aria-label", t.planPaciente);
    paciente.addEventListener("focus", recordarPlan);
    paciente.addEventListener("input", () => escribirPaciente(paciente));
    const info = document.createElement("textarea");
    info.className = "plan-hoja-input plan-hoja-info js-paciente-info";
    info.rows = 2;
    info.maxLength = 400;
    info.value = plan.pacienteInfo || "";
    info.placeholder = t.planPacienteInfoPh;
    info.setAttribute("aria-label", t.planObjetivo);
    info.addEventListener("focus", recordarPlan);
    info.addEventListener("input", () => escribirObjetivo(info));
    const fichas = document.createElement("div");
    fichas.className = "plan-fichas";
    fichas.append(fichaHoja("plan-ficha--paciente", t.planPaciente, paciente), fichaHoja("plan-ficha--objetivo", t.planObjetivo, info));
    pagina.append(cabeza, nombre, fichas);
    if (plan.imagen) {
        const foto = document.createElement("img");
        foto.className = "plan-hoja-propia";
        foto.src = plan.imagen;
        foto.alt = t.planTuImagen;
        foto.addEventListener("click", () => {
            const archivo = document.getElementById("plan-imagen-archivo");
            if (archivo) archivo.click();
        });
        pagina.append(foto);
    }
    plan.dias.forEach((dia, indice) => pagina.append(paginaHoja(dia, indice)));
    const pie = document.createElement("footer");
    pie.className = "plan-hoja-pie";
    const marca = document.createElement("span");
    marca.className = "plan-hoja-marca";
    const icono = document.createElement("img");
    icono.src = "/logo.png";
    icono.alt = "";
    const marcaTexto = document.createElement("span");
    marcaTexto.textContent = "Cyber-HUD";
    marca.append(icono, marcaTexto);
    const pieNombre = document.createElement("span");
    pieNombre.className = "plan-hoja-pie-nombre";
    pieNombre.textContent = nombreEntrenamiento();
    const numero = document.createElement("span");
    numero.textContent = plan.dias.length ? `1 / ${1 + paginasDeTexto().length}` : "";
    pie.append(marca, pieNombre, numero);
    pagina.append(pie);
    return pagina;
}


function paginasDeTexto() {
    return (plan.diapositivas || [])
        .map((slide, indice) => ({ slide, indice }))
        .filter((item) => item.slide && item.slide.tipo === "libre");
}

function paginaTexto(slide, indice, numero, total) {
    const t = traduccionesUI[idiomaActual];
    const pagina = document.createElement("article");
    pagina.className = "plan-hoja-pagina plan-hoja-pagina--texto";
    const titulo = document.createElement("input");
    titulo.className = "plan-hoja-input plan-hoja-diapo-titulo";
    titulo.type = "text";
    titulo.maxLength = 80;
    titulo.value = slide.titulo || "";
    titulo.placeholder = t.planDiapoTituloPh;
    titulo.setAttribute("aria-label", t.planDiapoTitulo);
    titulo.addEventListener("focus", recordarPlan);
    titulo.addEventListener("input", () => {
        slide.titulo = titulo.value.slice(0, 80);
        guardarPlan();
    });
    const texto = document.createElement("textarea");
    texto.className = "plan-hoja-input";
    texto.rows = 6;
    texto.maxLength = 500;
    texto.value = slide.texto || "";
    texto.placeholder = t.planDiapoTextoPh;
    texto.setAttribute("aria-label", t.planDiapoTexto);
    texto.addEventListener("focus", recordarPlan);
    texto.addEventListener("input", () => {
        slide.texto = texto.value.slice(0, 500);
        guardarPlan();
    });
    const acciones = document.createElement("div");
    acciones.className = "plan-bloque__acciones";
    acciones.append(botonPlan(t.planQuitar, false, () => quitarDiapositiva(indice)));
    const pie = document.createElement("footer");
    pie.className = "plan-hoja-pie";
    const marca = document.createElement("span");
    marca.className = "plan-hoja-marca";
    marca.textContent = "Cyber-HUD";
    const pieNombre = document.createElement("span");
    pieNombre.className = "plan-hoja-pie-nombre";
    pieNombre.textContent = nombreEntrenamiento();
    const cuenta = document.createElement("span");
    cuenta.textContent = `${numero} / ${total}`;
    pie.append(marca, pieNombre, cuenta);
    pagina.append(titulo, texto, acciones, pie);
    return pagina;
}

function aplicarClaseOrientacion() {
    const panel = document.getElementById("plan-panel");
    const vertical = plan.orientacion === "vertical";
    if (panel) panel.classList.toggle("is-vertical", vertical);
    const boton = document.getElementById("plan-orientacion");
    if (!boton) return;
    const t = traduccionesUI[idiomaActual];
    const etiqueta = boton.querySelector(".plan-accion__texto") || boton;
    etiqueta.textContent = vertical ? t.planVertical : t.planHorizontal;
    boton.setAttribute("aria-pressed", String(vertical));
}

function pintarHoja() {
    const caja = document.getElementById("plan-hoja");
    const marco = document.getElementById("plan-hoja-marco");
    const zoom = document.getElementById("plan-hoja-zoom");
    if (!caja) return;
    const t = traduccionesUI[idiomaActual];
    aplicarClaseOrientacion();
    const nombre = document.getElementById("plan-entrenamiento");
    if (nombre && document.activeElement !== nombre) nombre.value = plan.nombre || "";
    if (marco) marco.classList.toggle("is-ampliada", hojaAmpliada);
    if (zoom) {
        const etiqueta = zoom.querySelector(".plan-accion__texto") || zoom;
        etiqueta.textContent = hojaAmpliada ? t.planReducir : t.planAmpliar;
        zoom.setAttribute("aria-pressed", String(hojaAmpliada));
    }
    const textos = paginasDeTexto();
    const total = (plan.dias.length ? 1 : 0) + textos.length;
    caja.replaceChildren();
    if (plan.dias.length) caja.append(documentoHoja());
    textos.forEach((item, orden) => {
        caja.append(paginaTexto(item.slide, item.indice, (plan.dias.length ? 1 : 0) + orden + 1, total));
    });
    actualizarIndicador();
    restaurarSeleccion();
}

function alternarHoja() {
    hojaAmpliada = !hojaAmpliada;
    pintarHoja();
}

function abrirPanelLateral() {
    const panel = document.getElementById("plan-panel");
    const boton = document.getElementById("plan-panel-toggle");
    if (panel) panel.classList.remove("is-panel-cerrado");
    if (boton) boton.setAttribute("aria-pressed", "false");
}

function alternarPanelLateral() {
    const panel = document.getElementById("plan-panel");
    const boton = document.getElementById("plan-panel-toggle");
    if (!panel) return;
    const cerrado = !panel.classList.contains("is-panel-cerrado");
    panel.classList.toggle("is-panel-cerrado", cerrado);
    if (boton) boton.setAttribute("aria-pressed", String(cerrado));
}

function irAHoja() {
    const pagina = document.querySelector("#plan-hoja .plan-hoja-pagina.is-activa") || document.getElementById("plan-hoja-col");
    if (pagina) pagina.scrollIntoView({ behavior: "smooth", block: "start" });
}

function irAEditor() {
    const editor = document.getElementById("plan-dia-editor");
    if (editor) editor.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function pintarFigurasHoja() {
    const token = hojaToken + 1;
    hojaToken = token;
    const materiales = await materialesFigura();
    if (token !== hojaToken || !materiales) return;
    const sexo = plan.figura === "hombre" ? "hombre" : "mujer";
    const cajas = document.querySelectorAll("#plan-panel .plan-hoja-atlas");
    for (const caja of cajas) {
        if (token !== hojaToken) return;
        const dia = plan.dias[Number(caja.dataset.dia)];
        const item = dia && dia.ejercicios[Number(caja.dataset.ej)];
        caja.replaceChildren();
        if (!item || item.imagen) continue;
        const marcas = marcasDelDia({ ejercicios: [item] }, materiales.zonaMuscular);
        if (!marcas.length) continue;
        for (const lado of ["frente", "espalda"]) {
            if (token !== hojaToken) return;
            const canvas = await dibujarFigura(sexo, lado, marcas, materiales.atlas, 240);
            if (token !== hojaToken) return;
            canvas.setAttribute("role", "img");
            canvas.setAttribute("aria-label", lado === "frente" ? traduccionesUI[idiomaActual].planFrente : traduccionesUI[idiomaActual].planEspalda);
            const figura = document.createElement("figure");
            figura.className = "plan-figura-mini";
            const pie = document.createElement("figcaption");
            pie.textContent = lado === "frente" ? traduccionesUI[idiomaActual].planFrente : traduccionesUI[idiomaActual].planEspalda;
            figura.append(canvas, pie);
            caja.append(figura);
        }
    }
}

function pintarPlan() {
    const t = traduccionesUI[idiomaActual];
    const panel = document.getElementById("plan-panel");
    const editor = document.getElementById("plan-dia-editor");
    if (!panel || !editor) return;
    pintarMenuDias();
    editor.replaceChildren();

    const dia = diaActivo();
    if (!plan.abierta || !dia) {
        pintarLogo();
        pintarPaciente();
        pintarPresentacion();
        pintarHoja();
        cerrarPlan();
        marcarMusculosDelPlan();
        return;
    }

    const sumar = document.createElement("button");
    sumar.type = "button";
    sumar.className = "plan-sumar";
    sumar.textContent = t.planAgregarEjercicio;
    sumar.addEventListener("click", abrirElegir);

    const propio = document.createElement("button");
    propio.type = "button";
    propio.className = "plan-accion plan-propio";
    propio.textContent = t.planEjercicioPropio;
    const formulario = document.createElement("form");
    formulario.className = "plan-propio-form";
    formulario.hidden = true;
    const campo = document.createElement("input");
    campo.className = "plan-input";
    campo.type = "text";
    campo.maxLength = 80;
    campo.required = true;
    campo.placeholder = t.planNombreEjercicio;
    campo.setAttribute("aria-label", t.planNombreEjercicio);
    const musculo = document.createElement("select");
    musculo.className = "plan-input";
    musculo.setAttribute("aria-label", t.planMusculos);
    const vacio = document.createElement("option");
    vacio.value = "";
    vacio.textContent = t.planSinMusculo;
    musculo.append(vacio);
    (typeof ZONAS === "undefined" ? [] : ZONAS).filter((zona) => zona.id).forEach((zona) => {
        const opcion = document.createElement("option");
        opcion.value = zona.id;
        opcion.textContent = idiomaActual === "ES" ? zona.es : zona.en;
        musculo.append(opcion);
    });
    const confirmar = document.createElement("button");
    confirmar.type = "submit";
    confirmar.className = "plan-accion";
    confirmar.textContent = t.planAgregarEjercicio;
    propio.addEventListener("click", () => {
        formulario.hidden = !formulario.hidden;
        if (!formulario.hidden) campo.focus();
    });
    formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        agregarEjercicioPropio(campo.value, musculo.value);
    });
    formulario.append(campo, musculo, confirmar);

    const musculos = document.createElement("p");
    musculos.className = "plan-musculos";
    const nombres = nombresMusculosDelPlan();
    musculos.hidden = nombres.length === 0;
    musculos.textContent = nombres.length ? `${t.planMusculos}: ${nombres.join(", ")}` : "";

    editor.append(sumar, propio, formulario, musculos);
    pintarDiasHerramientas();
    pintarLogo();
    pintarPaciente();
    pintarImagenPropia();
    pintarPresentacion();
    pintarHoja();
    marcarSexoPlan();
    pintarFigurasDia();
    marcarMusculosDelPlan();
    sincronizarVistaPlan();
}

function pintarDiasHerramientas() {
    const caja = document.getElementById("plan-dias-acciones");
    if (!caja) return;
    const t = traduccionesUI[idiomaActual];
    const dia = diaActivo();
    caja.replaceChildren();
    if (!dia) return;
    const indice = plan.diaActivo;
    const nombre = document.createElement("input");
    nombre.className = "plan-input js-nombre-dia";
    nombre.type = "text";
    nombre.maxLength = 40;
    nombre.value = dia.nombre;
    nombre.placeholder = t.planDiaN.replace("{n}", String(indice + 1));
    nombre.setAttribute("aria-label", t.planNombre);
    nombre.addEventListener("focus", recordarPlan);
    nombre.addEventListener("input", () => {
        dia.nombre = nombre.value.slice(0, 40);
        document.querySelectorAll(`.hud-menu__dia[data-dia-indice="${indice}"]`).forEach((boton) => {
            boton.textContent = nombreVisible(dia, indice);
        });
        document.querySelectorAll(`.plan-hoja-dia[data-dia="${indice}"]`).forEach((campo) => {
            if (campo !== nombre) campo.value = dia.nombre;
        });
        guardarPlan();
    });
    const quitar = botonPlan(t.planQuitarDia, false, () => quitarDia(indice));
    quitar.classList.add("plan-quitar-dia");
    const acciones = document.createElement("div");
    acciones.className = "plan-dias-botones";
    acciones.append(
        botonPlan(t.planSubirDia, indice === 0, () => moverDia(indice, -1)),
        botonPlan(t.planBajarDia, indice === plan.dias.length - 1, () => moverDia(indice, 1)),
        botonPlan(t.planDuplicarDia, plan.dias.length >= 31, () => duplicarDia(indice)),
        quitar,
    );
    caja.append(nombre, acciones);
}

function mostrarSeccion(nombre) {
    const panel = document.getElementById("plan-panel");
    document.querySelectorAll(".plan-seccion").forEach((nodo) => {
        nodo.hidden = nodo.dataset.seccion !== nombre;
    });
    document.querySelectorAll(".plan-riel__btn[data-seccion]").forEach((boton) => {
        const activo = boton.dataset.seccion === nombre;
        boton.classList.toggle("is-activa", activo);
        boton.setAttribute("aria-pressed", String(activo));
    });
    if (panel) {
        panel.classList.remove("is-riel-cerrado");
        if (pantallaEstrecha()) {
            panel.classList.add("is-capa-riel");
            panel.classList.remove("is-capa-props");
        }
    }
}

function actualizarIndicador() {
    const textos = paginasDeTexto();
    const total = Math.max(1, plan.dias.length + textos.length);
    if (paginaVista >= total) paginaVista = 0;
    const indicador = document.getElementById("plan-pagina-indicador");
    const medida = document.getElementById("plan-medida");
    const t = traduccionesUI[idiomaActual];
    if (indicador) {
        indicador.textContent = (t.planPagina || "Página {n} de {total}")
            .replace("{n}", String(paginaVista + 1))
            .replace("{total}", String(total));
    }
    if (medida) medida.textContent = plan.orientacion === "vertical" ? t.planMedidaV : t.planMedidaH;
}

function irPaginaDocumento(delta) {
    const nodos = [...document.querySelectorAll("#plan-hoja .plan-dia-seccion, #plan-hoja .plan-hoja-pagina--texto")];
    if (!nodos.length) return;
    paginaVista = Math.max(0, Math.min(nodos.length - 1, paginaVista + delta));
    nodos[paginaVista].scrollIntoView({ behavior: "smooth", block: "start" });
    actualizarIndicador();
}

function restaurarSeleccion() {
    if (!bloqueSeleccionado) {
        pintarPropiedades();
        return;
    }
    const { dia, ej } = bloqueSeleccionado;
    const fila = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"]`);
    if (!fila) {
        bloqueSeleccionado = null;
        pintarPropiedades();
        return;
    }
    fila.classList.add("is-seleccionado");
    pintarPropiedades();
}

function ajustarNumero(valor, delta) {
    const texto = String(valor || "");
    if (!/\d/.test(texto)) return delta > 0 ? "1" : "";
    return texto.replace(/\d+/g, (numero) => String(Math.max(0, Number(numero) + delta)));
}

function bloqueEnEdicion() {
    if (!bloqueSeleccionado) return null;
    const dia = plan.dias[bloqueSeleccionado.dia];
    const item = dia && dia.ejercicios[bloqueSeleccionado.ej];
    if (!item) return null;
    return { dia: bloqueSeleccionado.dia, ej: bloqueSeleccionado.ej, item };
}

function pintarPropiedades() {
    const caja = document.getElementById("plan-propiedades");
    if (!caja) return;
    const t = traduccionesUI[idiomaActual];
    const elegido = bloqueEnEdicion();
    caja.replaceChildren();
    const cabeza = document.createElement("div");
    cabeza.className = "plan-props__cabeza";
    const titulo = document.createElement("h3");
    titulo.textContent = elegido ? t.planSeleccionado : t.planDocumento;
    const cerrar = document.createElement("button");
    cerrar.type = "button";
    cerrar.className = "plan-accion";
    cerrar.textContent = t.planOcultarPanel;
    cerrar.addEventListener("click", () => {
        const panel = document.getElementById("plan-panel");
        if (!panel) return;
        panel.classList.add("is-props-cerrado");
        panel.classList.remove("is-capa-props");
    });
    cabeza.append(titulo, cerrar);
    caja.append(cabeza);
    if (!elegido) {
        caja.append(propiedadesDocumento());
        return;
    }
    const pestañas = document.createElement("div");
    pestañas.className = "plan-pestañas";
    ["general", "imagen", "diseno"].forEach((clave) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "plan-pestaña";
        boton.classList.toggle("is-activa", pestañaPropiedad === clave);
        const textos = { general: t.planGeneral, imagen: t.planPestanaImagen, diseno: t.planDiseno };
        boton.textContent = textos[clave];
        boton.addEventListener("click", () => {
            pestañaPropiedad = clave;
            pintarPropiedades();
        });
        pestañas.append(boton);
    });
    caja.append(pestañas);
    if (pestañaPropiedad === "imagen") caja.append(propiedadesImagen(elegido));
    else if (pestañaPropiedad === "diseno") caja.append(propiedadesDiseno(elegido));
    else caja.append(propiedadesGeneral(elegido));
    const pie = document.createElement("div");
    pie.className = "plan-props__pie";
    const duplicar = document.createElement("button");
    duplicar.type = "button";
    duplicar.className = "plan-accion";
    duplicar.textContent = t.planDuplicar;
    duplicar.addEventListener("click", () => duplicarEnDia(elegido.dia, elegido.ej));
    const eliminar = document.createElement("button");
    eliminar.type = "button";
    eliminar.className = "plan-accion plan-accion--peligro";
    eliminar.textContent = t.planEliminar;
    eliminar.addEventListener("click", () => {
        plan.diaActivo = elegido.dia;
        quitarDelPlan(elegido.ej);
    });
    pie.append(duplicar, eliminar);
    caja.append(pie);
    pintarFigurasHoja();
}

function propiedadesDocumento() {
    const t = traduccionesUI[idiomaActual];
    const caja = document.createElement("div");
    caja.className = "plan-props__cuerpo";
    const nombre = document.createElement("input");
    nombre.className = "plan-input js-nombre-rutina";
    nombre.type = "text";
    nombre.maxLength = 80;
    nombre.value = plan.nombre || "";
    nombre.placeholder = t.planTitulo;
    nombre.setAttribute("aria-label", t.planNombreRutina);
    nombre.addEventListener("focus", recordarPlan);
    nombre.addEventListener("input", () => escribirNombreRutina(nombre));
    const paciente = document.createElement("input");
    paciente.className = "plan-input js-paciente";
    paciente.type = "text";
    paciente.maxLength = 80;
    paciente.value = plan.paciente || "";
    paciente.placeholder = t.planPacientePh;
    paciente.setAttribute("aria-label", t.planPaciente);
    paciente.addEventListener("focus", recordarPlan);
    paciente.addEventListener("input", () => escribirPaciente(paciente));
    const info = document.createElement("textarea");
    info.className = "plan-input js-paciente-info";
    info.rows = 3;
    info.maxLength = 400;
    info.value = plan.pacienteInfo || "";
    info.placeholder = t.planPacienteInfoPh;
    info.setAttribute("aria-label", t.planObjetivo);
    info.addEventListener("focus", recordarPlan);
    info.addEventListener("input", () => escribirObjetivo(info));
    caja.append(etiquetaCampo(t.planNombreRutina, nombre), etiquetaCampo(t.planPaciente, paciente), etiquetaCampo(t.planObjetivo, info));
    return caja;
}

function etiquetaCampo(texto, control) {
    const caja = document.createElement("label");
    caja.className = "plan-campo";
    const nombre = document.createElement("span");
    nombre.textContent = texto;
    caja.append(nombre, control);
    return caja;
}

function propiedadesGeneral(elegido) {
    const t = traduccionesUI[idiomaActual];
    const { item, dia, ej } = elegido;
    const caja = document.createElement("div");
    caja.className = "plan-props__cuerpo";
    const titulo = document.createElement("input");
    titulo.className = "plan-input js-titulo-ejercicio";
    titulo.type = "text";
    titulo.maxLength = 300;
    titulo.dataset.dia = String(dia);
    titulo.dataset.ej = String(ej);
    titulo.value = tituloGuardado(item);
    titulo.setAttribute("aria-label", t.planNombreEjercicio);
    titulo.addEventListener("focus", recordarPlan);
    titulo.addEventListener("input", () => escribirTituloEjercicio(item, titulo));
    caja.append(etiquetaCampo(t.planNombreEjercicio, titulo));
    [
        ["series", 20, t.planSeries],
        ["repeticiones", 20, t.planRepeticiones],
        ["peso", 30, t.planPeso],
        ["descanso", 20, t.planDescanso],
    ].forEach(([clave, tope, etiqueta]) => caja.append(stepperCarga(item, dia, ej, clave, tope, etiqueta)));
    const nota = document.createElement("textarea");
    nota.className = "plan-input js-nota-panel";
    nota.rows = 3;
    nota.maxLength = 200;
    nota.value = item.nota || "";
    nota.placeholder = t.planObservaciones;
    nota.setAttribute("aria-label", t.planObservaciones);
    nota.addEventListener("focus", recordarPlan);
    nota.addEventListener("input", () => {
        item.nota = nota.value.slice(0, 200);
        const hoja = document.querySelector(`#plan-hoja .js-nota-ejercicio[data-dia="${dia}"][data-ej="${ej}"]`);
        if (hoja && document.activeElement !== hoja) hoja.value = item.nota;
        guardarPlan();
    });
    caja.append(etiquetaCampo(t.planObservaciones, nota));
    return caja;
}

function stepperCarga(item, dia, ej, clave, tope, etiqueta) {
    const fila = document.createElement("div");
    fila.className = "plan-stepper";
    const nombre = document.createElement("span");
    nombre.textContent = etiqueta;
    const controles = document.createElement("div");
    controles.className = "plan-stepper__controles";
    const input = document.createElement("input");
    input.className = "plan-input";
    input.type = "text";
    input.maxLength = tope;
    input.dataset.clave = clave;
    input.value = item[clave] || "";
    input.setAttribute("aria-label", etiqueta);
    const aplicar = (valor) => {
        item[clave] = String(valor).slice(0, tope);
        input.value = item[clave];
        const hoja = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"] [data-clave="${clave}"]`);
        if (hoja) hoja.value = item[clave];
        guardarPlan();
    };
    input.addEventListener("focus", recordarPlan);
    input.addEventListener("input", () => aplicar(input.value));
    const menos = document.createElement("button");
    menos.type = "button";
    menos.textContent = "−";
    menos.setAttribute("aria-label", `${etiqueta} −`);
    menos.addEventListener("click", () => {
        recordarPlan();
        aplicar(ajustarNumero(item[clave], -1));
    });
    const mas = document.createElement("button");
    mas.type = "button";
    mas.textContent = "+";
    mas.setAttribute("aria-label", `${etiqueta} +`);
    mas.addEventListener("click", () => {
        recordarPlan();
        aplicar(ajustarNumero(item[clave], 1));
    });
    controles.append(menos, input, mas);
    fila.append(nombre, controles);
    return fila;
}

function propiedadesImagen(elegido) {
    const t = traduccionesUI[idiomaActual];
    const { item, dia, ej } = elegido;
    const caja = document.createElement("div");
    caja.className = "plan-props__cuerpo";
    const atlas = document.createElement("div");
    atlas.className = "plan-hoja-atlas plan-hoja-atlas--panel";
    atlas.dataset.dia = String(dia);
    atlas.dataset.ej = String(ej);
    const cambiar = document.createElement("button");
    cambiar.type = "button";
    cambiar.className = "plan-accion";
    cambiar.textContent = item.imagen ? t.planCambiarImagenes : t.planSubirImagen;
    cambiar.addEventListener("click", () => {
        const archivo = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"] input[type=file]`);
        if (archivo) archivo.click();
    });
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.className = "plan-accion";
    quitar.textContent = t.planQuitarImagen;
    quitar.hidden = !item.imagen;
    quitar.addEventListener("click", () => {
        plan.diaActivo = dia;
        quitarImagenEjercicio(ej);
    });
    const tamano = document.createElement("input");
    tamano.type = "range";
    tamano.min = "72";
    tamano.max = "140";
    tamano.step = "4";
    tamano.value = String(fotoAltoGuardada(item.fotoAlto));
    tamano.setAttribute("aria-label", t.planTamano);
    tamano.addEventListener("input", () => {
        item.fotoAlto = fotoAltoGuardada(Number(tamano.value));
        const fila = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"]`);
        if (fila) fila.style.setProperty("--foto-alto", `${item.fotoAlto}px`);
        guardarPlan();
    });
    if (item.imagen) {
        const img = document.createElement("img");
        img.className = "plan-props-foto";
        img.src = item.imagen;
        img.alt = t.planTuImagen;
        caja.append(img);
    } else {
        caja.append(atlas);
    }
    caja.append(cambiar, quitar, etiquetaCampo(t.planTamano, tamano));
    return caja;
}

function propiedadesDiseno(elegido) {
    const t = traduccionesUI[idiomaActual];
    const { item, dia, ej } = elegido;
    const caja = document.createElement("div");
    caja.className = "plan-props__cuerpo";
    const layouts = document.createElement("div");
    layouts.className = "plan-layouts";
    [["fila", t.planDisenoFila], ["pila", t.planDisenoPila]].forEach(([valor, texto]) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "plan-accion";
        boton.textContent = texto;
        boton.setAttribute("aria-pressed", String((item.diseno === "pila" ? "pila" : "fila") === valor));
        boton.addEventListener("click", () => {
            recordarPlan();
            item.diseno = valor;
            const fila = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"]`);
            if (fila) aspectoTarjeta(fila, item);
            guardarPlan();
            pintarPropiedades();
        });
        layouts.append(boton);
    });
    caja.append(layouts);
    ["series", "repeticiones", "peso", "descanso", "nota", "imagenes"].forEach((clave) => {
        const etiqueta = {
            series: t.planSeries,
            repeticiones: t.planRepeticiones,
            peso: t.planPeso,
            descanso: t.planDescanso,
            nota: t.planObservaciones,
            imagenes: t.planPestanaImagen,
        }[clave];
        const fila = document.createElement("label");
        fila.className = "plan-check";
        const cajaCheck = document.createElement("input");
        cajaCheck.type = "checkbox";
        const ocultos = new Set(ocultosGuardados(item.ocultos).split(",").filter(Boolean));
        cajaCheck.checked = !ocultos.has(clave);
        cajaCheck.addEventListener("change", () => {
            recordarPlan();
            const actuales = new Set(ocultosGuardados(item.ocultos).split(",").filter(Boolean));
            if (cajaCheck.checked) actuales.delete(clave);
            else actuales.add(clave);
            item.ocultos = ocultosGuardados([...actuales].join(","));
            const tarjeta = document.querySelector(`#plan-hoja .plan-hoja-ejercicio[data-dia="${dia}"][data-ej="${ej}"]`);
            if (tarjeta) aspectoTarjeta(tarjeta, item);
            guardarPlan();
        });
        const texto = document.createElement("span");
        texto.textContent = `${t.planMostrar} ${etiqueta}`;
        fila.append(cajaCheck, texto);
        caja.append(fila);
    });
    return caja;
}

function botonPlan(texto, desactivado, alClick) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "plan-accion";
    boton.textContent = texto;
    boton.disabled = desactivado;
    boton.addEventListener("click", alClick);
    return boton;
}

function pintarCuenta() {
    const nombre = document.getElementById("cuenta-nombre");
    const entrar = document.getElementById("btn-entrar");
    const salir = document.getElementById("btn-salir");
    const panel = document.getElementById("cuenta-panel");
    if (!nombre || !entrar || !salir) return;
    const activa = Boolean(sesionActual);
    nombre.hidden = !activa;
    nombre.textContent = activa ? sesionActual.usuario : "";
    entrar.hidden = activa;
    salir.hidden = !activa;
    if (activa && panel) cerrarCuenta();
}

function olvidarSesion() {
    sesionActual = null;
    plan = planVacio();
    planRevision += 1;
    planEnviado = planRevision;
    pintarCuenta();
    pintarPlan();
    if (typeof listaEjerciciosActuales !== "undefined") {
        renderizarEjercicios(listaEjerciciosActuales);
    }
}

function mensajeCuenta(codigo) {
    const t = traduccionesUI[idiomaActual];
    if (codigo === 409) return t.cuentaOcupado;
    if (codigo === 401) return t.cuentaError;
    if (codigo === 400) return t.cuentaInvalida;
    return t.cuentaFallo;
}

async function enviarCredenciales(crear) {
    const error = document.getElementById(crear ? "cuenta-registro-error" : "cuenta-error");
    const usuarioEl = document.getElementById(crear ? "cuenta-nuevo" : "cuenta-usuario");
    const claveEl = document.getElementById(crear ? "cuenta-nueva-clave" : "cuenta-clave");
    const usuario = usuarioEl.value.trim();
    const clave = claveEl.value;
    if (error) error.textContent = "";
    if (crear) {
        const repetir = document.getElementById("cuenta-nueva-clave2").value;
        if (clave !== repetir) {
            if (error) error.textContent = traduccionesUI[idiomaActual].cuentaClavesDistintas;
            return;
        }
    }
    try {
        const respuesta = await fetch(crear ? CUENTA_URL : SESION_URL, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ usuario, clave }),
        });
        if (!respuesta.ok) {
            if (error) error.textContent = mensajeCuenta(respuesta.status);
            return;
        }
        const dato = await respuesta.json();
        document.getElementById("cuenta-clave").value = "";
        const nuevaClave = document.getElementById("cuenta-nueva-clave");
        const nuevaClave2 = document.getElementById("cuenta-nueva-clave2");
        if (nuevaClave) nuevaClave.value = "";
        if (nuevaClave2) nuevaClave2.value = "";
        sesionActual = dato.usuario;
        plan = leerPlan();
        planRevision += 1;
        planEnviado = planRevision;
        pintarCuenta();
        pintarPlan();
        renderizarEjercicios(listaEjerciciosActuales);
        await traerPlanServidor();
    } catch {
        if (error) error.textContent = traduccionesUI[idiomaActual].cuentaFallo;
    }
}

async function salirDeLaCuenta() {
    try {
        await fetch(`${SESION_URL}/cerrar`, { method: "POST", credentials: "include" });
    } catch {
        /* la pantalla deja de mostrar la rutina aunque el servidor no responda */
    }
    olvidarSesion();
}

async function traerSesion() {
    try {
        const respuesta = await fetch(SESION_URL, { credentials: "include" });
        if (!respuesta.ok) return;
        const dato = await respuesta.json();
        if (!dato.usuario) {
            pintarCuenta();
            return;
        }
        sesionActual = dato.usuario;
        plan = leerPlan();
        pintarCuenta();
        pintarPlan();
        renderizarEjercicios(listaEjerciciosActuales);
        await traerPlanServidor();
    } catch {
        pintarCuenta();
    }
}

function inicializarCuenta() {
    const entrar = document.getElementById("btn-entrar");
    const salir = document.getElementById("btn-salir");
    const form = document.getElementById("cuenta-form");
    const crear = document.getElementById("cuenta-crear");
    if (!entrar || entrar.dataset.ready) return;
    entrar.dataset.ready = "true";
    entrar.addEventListener("click", pedirCuenta);
    if (salir) salir.addEventListener("click", salirDeLaCuenta);
    if (form) {
        form.addEventListener("submit", (evento) => {
            evento.preventDefault();
            enviarCredenciales(false);
        });
    }
    if (crear) crear.addEventListener("click", () => modoCuenta(true));
    const registro = document.getElementById("cuenta-registro");
    const volver = document.getElementById("cuenta-volver");
    if (registro) {
        registro.addEventListener("submit", (evento) => {
            evento.preventDefault();
            enviarCredenciales(true);
        });
    }
    if (volver) volver.addEventListener("click", () => modoCuenta(false));
    document.querySelectorAll(".cuenta-ver").forEach((boton) => {
        boton.addEventListener("click", () => {
            const clave = document.getElementById(boton.dataset.objetivo);
            if (!clave) return;
            const visible = clave.type === "password";
            clave.type = visible ? "text" : "password";
            boton.setAttribute("aria-pressed", String(visible));
            const textos = traduccionesUI[idiomaActual];
            boton.setAttribute("aria-label", visible ? textos.cuentaOcultarClave : textos.cuentaVerClave);
        });
    });
    const panel = document.getElementById("cuenta-panel");
    const cerrar = document.getElementById("cuenta-cerrar");
    if (cerrar) cerrar.addEventListener("click", cerrarCuenta);
    if (panel) {
        panel.addEventListener("click", (evento) => {
            if (evento.target === panel) cerrarCuenta();
        });
    }
    traerSesion();
}

let PDF_ANCHO = 842;
let PDF_ALTO = 595;
const PDF_MARGEN_X = 48;
const PDF_MARGEN_INF = 58;
const PDF_TOPE = 780;
const PDF_ESTILO = {
    titulo: { font: "F2", size: 18, leading: 22, gapBefore: 0, color: "0 0 0" },
    dia: { font: "F2", size: 13, leading: 18, gapBefore: 16, color: "0 0 0" },
    ejercicio: { font: "F1", size: 11, leading: 15, gapBefore: 8, color: "0.1 0.1 0.1" },
    nota: { font: "F1", size: 10, leading: 13, gapBefore: 2, color: "0.25 0.25 0.25", indent: 16 },
    etiqueta: { font: "F1", size: 9, leading: 12, gapBefore: 10, color: "0.35 0.35 0.35" },
    paciente: { font: "F2", size: 13, leading: 16, gapBefore: 2, color: "0 0 0" },
    info: { font: "F1", size: 10, leading: 13, gapBefore: 1, color: "0.2 0.2 0.2" },
    diapoTitulo: { font: "F2", size: 22, leading: 28, gapBefore: 12, color: "0 0 0", centro: true },
    diapoTexto: { font: "F1", size: 13, leading: 18, gapBefore: 8, color: "0.12 0.12 0.12" },
};
const WIN_ANSI_EXTRA = {
    "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85,
    "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a,
    "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92,
    "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97,
    "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c,
    "ž": 0x9e, "Ÿ": 0x9f,
};

const fotosFigura = new Map();
let atlasListo = null;
let zonasListas = null;
let figurasToken = 0;
let pdfEnCurso = false;

function materialesFigura() {
    if (!atlasListo) atlasListo = import("/visor-atlas.js?v=regiones3");
    if (!zonasListas) zonasListas = import("/visor-musculos.js");
    return Promise.all([atlasListo, zonasListas]).then(([atlas, zonas]) => ({
        atlas: atlas.atlasRegiones,
        zonaMuscular: zonas.zonaMuscular,
    })).catch(() => null);
}

function cargarImagen(url) {
    return new Promise((resolve, reject) => {
        const imagen = new Image();
        imagen.onload = () => resolve(imagen);
        imagen.onerror = () => reject(new Error("imagen"));
        imagen.src = url;
    });
}

function fotoFigura(sexo, lado) {
    const quien = sexo === "hombre" ? "hombre" : "mujer";
    const vista = lado === "espalda" ? "espalda" : "frente";
    const clave = `${quien}-${vista}`;
    if (!fotosFigura.has(clave)) fotosFigura.set(clave, cargarImagen(`/musculos/${clave}.jpg`));
    return fotosFigura.get(clave);
}

function recorteFigura(sexo) {
    const ancho = sexo === "hombre" ? 768 : 819;
    const alto = 1024;
    return {
        x: ancho * 0.22,
        y: alto * 0.005,
        ancho: ancho * 0.56,
        alto: alto * 0.99,
        fotoAncho: ancho,
        fotoAlto: alto,
    };
}

function marcasDelDia(dia, zonaMuscular) {
    const papeles = new Map();
    dia.ejercicios.forEach((item) => {
        const texto = `${item.tituloEs || ""} ${item.tituloEn || ""}`.toLowerCase();
        const sentadilla = texto.includes("sentadilla") || texto.includes("squat");
        const zona = zonaMuscular({ MUSCLE_ID: item.muscleId }, sentadilla);
        if (!zona) return;
        zona.musculos.forEach((musculo) => {
            if (papeles.get(musculo.id) !== "principal") papeles.set(musculo.id, musculo.papel);
        });
    });
    return [...papeles.entries()].map(([id, papel]) => ({ id, papel }));
}

async function dibujarFigura(sexo, lado, marcas, atlas, altoPx) {
    const recorte = recorteFigura(sexo);
    const anchoPx = Math.max(1, Math.round(altoPx * recorte.ancho / recorte.alto));
    const canvas = document.createElement("canvas");
    canvas.width = anchoPx;
    canvas.height = altoPx;
    const ctx = canvas.getContext("2d");
    const foto = await fotoFigura(sexo, lado);
    ctx.drawImage(foto, recorte.x, recorte.y, recorte.ancho, recorte.alto, 0, 0, anchoPx, altoPx);
    const escala = anchoPx / recorte.ancho;
    const mapa = ((atlas[sexo] || atlas.mujer || {})[lado]) || {};
    marcas.forEach((marca) => {
        const d = mapa[marca.id];
        if (!d) return;
        ctx.save();
        ctx.scale(escala, escala);
        ctx.translate(-recorte.x, -recorte.y);
        ctx.fillStyle = marca.papel === "secundario" ? "rgba(142, 230, 180, 0.5)" : "rgba(40, 240, 231, 0.55)";
        const trazo = new Path2D(d);
        ctx.fill(trazo);
        ctx.strokeStyle = "rgba(36, 50, 63, 0.4)";
        ctx.lineWidth = 1.5;
        ctx.stroke(trazo);
        ctx.restore();
    });
    return canvas;
}

function bytesDeDataUrl(dataUrl) {
    const b64 = String(dataUrl).split(",")[1] || "";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

const jpegFiguraCache = new Map();

async function jpegFigura(sexo, lado, marcas, atlas, altoPx = 420) {
    const clave = `${sexo}|${lado}|${altoPx}|${marcas.map((marca) => `${marca.id}:${marca.papel}`).join(",")}`;
    if (!jpegFiguraCache.has(clave)) {
        jpegFiguraCache.set(clave, dibujarFigura(sexo, lado, marcas, atlas, altoPx).then((canvas) => ({
            jpeg: bytesDeDataUrl(canvas.toDataURL("image/jpeg", 0.82)),
            pxAncho: canvas.width,
            pxAlto: canvas.height,
        })));
    }
    return jpegFiguraCache.get(clave);
}

async function comprimirImagen(archivo, opciones = {}) {
    const maxLado = opciones.maxLado || 900;
    const tope = opciones.tope || 450_000;
    const url = URL.createObjectURL(archivo);
    try {
        const imagen = await cargarImagen(url);
        const lado = Math.max(imagen.width, imagen.height) || 1;
        const escala = Math.min(1, maxLado / lado);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(imagen.width * escala));
        canvas.height = Math.max(1, Math.round(imagen.height * escala));
        const ctx = canvas.getContext("2d");
        if (opciones.fondo) {
            ctx.fillStyle = opciones.fondo;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);
        let calidad = 0.82;
        let data = canvas.toDataURL("image/jpeg", calidad);
        while (data.length > tope && calidad > 0.45) {
            calidad -= 0.1;
            data = canvas.toDataURL("image/jpeg", calidad);
        }
        return imagenGuardada(data, tope);
    } finally {
        URL.revokeObjectURL(url);
    }
}

function pintarLogo() {
    const previa = document.getElementById("plan-logo-previa");
    const quitar = document.getElementById("plan-logo-quitar");
    if (!previa || !quitar) return;
    const t = traduccionesUI[idiomaActual];
    if (plan.logo) {
        previa.src = plan.logo;
        previa.hidden = false;
        previa.alt = t.planLogo;
        quitar.hidden = false;
    } else {
        previa.removeAttribute("src");
        previa.hidden = true;
        previa.alt = "";
        quitar.hidden = true;
    }
}

function pintarPaciente() {
    const nombre = document.getElementById("plan-paciente");
    const info = document.getElementById("plan-paciente-info");
    if (nombre && document.activeElement !== nombre) nombre.value = plan.paciente || "";
    if (info && document.activeElement !== info) info.value = plan.pacienteInfo || "";
}

async function elegirLogo(evento) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    const error = document.getElementById("plan-logo-error");
    const t = traduccionesUI[idiomaActual];
    if (!archivo) return;
    try {
        const data = await comprimirImagen(archivo, { maxLado: 640, tope: 250_000, fondo: "#ffffff" });
        if (!data) {
            if (error) {
                error.hidden = false;
                error.textContent = t.planImagenGrande;
            }
            return;
        }
        if (error) error.hidden = true;
        recordarPlan();
        plan.logo = data;
        guardarPlan();
        pintarLogo();
        pintarHoja();
    } catch {
        if (error) {
            error.hidden = false;
            error.textContent = t.planImagenMala;
        }
    }
}

function quitarLogo() {
    recordarPlan();
    plan.logo = "";
    const error = document.getElementById("plan-logo-error");
    if (error) error.hidden = true;
    guardarPlan();
    pintarLogo();
    pintarHoja();
}

function pintarImagenPropia() {
    const previa = document.getElementById("plan-imagen-previa");
    const quitar = document.getElementById("plan-imagen-quitar");
    const error = document.getElementById("plan-imagen-error");
    if (!previa || !quitar) return;
    const t = traduccionesUI[idiomaActual];
    if (plan.imagen) {
        previa.src = plan.imagen;
        previa.hidden = false;
        previa.alt = t.planTuImagen;
        quitar.hidden = false;
    } else {
        previa.removeAttribute("src");
        previa.hidden = true;
        previa.alt = "";
        quitar.hidden = true;
    }
    if (error && !error.hidden && plan.imagen) error.hidden = true;
}

function marcarSexoPlan() {
    const sexo = plan.figura === "hombre" ? "hombre" : "mujer";
    document.querySelectorAll("[data-figura]").forEach((boton) => {
        boton.setAttribute("aria-pressed", String(boton.dataset.figura === sexo));
    });
}

function fotosDelEjercicio(item, indice) {
    const t = traduccionesUI[idiomaActual];
    const fotos = document.createElement("div");
    fotos.className = "plan-fila__fotos";
    const atlas = document.createElement("div");
    atlas.className = "plan-fila__atlas";
    const propia = document.createElement("div");
    propia.className = "plan-fila__propia";
    if (item.imagen) {
        const previa = document.createElement("img");
        previa.src = item.imagen;
        previa.alt = t.planTuImagen;
        propia.append(previa);
    }
    const etiqueta = document.createElement("label");
    etiqueta.className = "plan-subir";
    const archivo = document.createElement("input");
    archivo.type = "file";
    archivo.accept = "image/jpeg,image/png,image/webp,image/gif";
    archivo.setAttribute("aria-label", `${t.planSubirImagen}: ${tituloGuardado(item)}`);
    const texto = document.createElement("span");
    texto.textContent = t.planSubirImagen;
    etiqueta.append(archivo, texto);
    archivo.addEventListener("change", (evento) => elegirImagenEjercicio(evento, indice));
    propia.append(etiqueta);
    if (item.imagen) propia.append(botonPlan(t.planQuitarImagen, false, () => quitarImagenEjercicio(indice)));
    fotos.append(atlas, propia);
    return fotos;
}

async function elegirImagenEjercicio(evento, indice) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    const dia = diaActivo();
    const error = document.getElementById("plan-imagen-error");
    const t = traduccionesUI[idiomaActual];
    if (!archivo || !dia || !dia.ejercicios[indice]) return;
    try {
        const data = await comprimirImagen(archivo, { maxLado: 640, tope: 140_000 });
        if (!data) {
            if (error) {
                error.hidden = false;
                error.textContent = t.planImagenGrande;
            }
            return;
        }
        if (error) error.hidden = true;
        recordarPlan();
        dia.ejercicios[indice].imagen = data;
        guardarPlan();
        pintarPlan();
    } catch {
        if (error) {
            error.hidden = false;
            error.textContent = t.planImagenMala;
        }
    }
}

function quitarImagenEjercicio(indice) {
    const dia = diaActivo();
    if (!dia || !dia.ejercicios[indice]) return;
    recordarPlan();
    dia.ejercicios[indice].imagen = "";
    guardarPlan();
    pintarPlan();
}

async function pintarFigurasDia() {
    const token = figurasToken + 1;
    figurasToken = token;
    const dia = diaActivo();
    const materiales = await materialesFigura();
    if (token !== figurasToken || !dia || !materiales) return;
    const cajas = document.querySelectorAll("#plan-dia-editor .plan-fila__atlas");
    const t = traduccionesUI[idiomaActual];
    const sexo = plan.figura === "hombre" ? "hombre" : "mujer";
    for (let indice = 0; indice < dia.ejercicios.length; indice += 1) {
        const caja = cajas[indice];
        if (!caja) continue;
        caja.replaceChildren();
        const marcas = marcasDelDia({ ejercicios: [dia.ejercicios[indice]] }, materiales.zonaMuscular);
        if (!marcas.length) continue;
        for (const lado of ["frente", "espalda"]) {
            if (token !== figurasToken) return;
            const canvas = await dibujarFigura(sexo, lado, marcas, materiales.atlas, 280);
            if (token !== figurasToken) return;
            const figura = document.createElement("figure");
            const pie = lado === "frente" ? t.planFrente : t.planEspalda;
            canvas.setAttribute("role", "img");
            canvas.setAttribute("aria-label", pie);
            const caption = document.createElement("figcaption");
            caption.textContent = pie;
            figura.append(canvas, caption);
            caja.append(figura);
        }
    }
}

async function elegirImagenPropia(evento) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    const error = document.getElementById("plan-imagen-error");
    const t = traduccionesUI[idiomaActual];
    if (!archivo) return;
    try {
        const data = await comprimirImagen(archivo);
        if (!data) {
            if (error) {
                error.hidden = false;
                error.textContent = t.planImagenGrande;
            }
            return;
        }
        if (error) error.hidden = true;
        recordarPlan();
        plan.imagen = data;
        guardarPlan();
        pintarImagenPropia();
        pintarHoja();
    } catch {
        if (error) {
            error.hidden = false;
            error.textContent = t.planImagenMala;
        }
    }
}

function quitarImagenPropia() {
    recordarPlan();
    plan.imagen = "";
    const error = document.getElementById("plan-imagen-error");
    if (error) error.hidden = true;
    guardarPlan();
    pintarImagenPropia();
    pintarHoja();
}

function elegirFigura(sexo) {
    const siguiente = sexo === "hombre" ? "hombre" : "mujer";
    if (plan.figura === siguiente) return;
    recordarPlan();
    plan.figura = siguiente;
    guardarPlan();
    marcarSexoPlan();
    pintarFigurasDia();
    pintarHoja();
}

function partirTextoPdf(texto, negrita, tamano, ancho) {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${negrita ? 700 : 400} ${tamano}px Helvetica, Arial, sans-serif`;
    const cabe = (linea) => ctx.measureText(linea).width <= ancho;
    const palabras = String(texto).split(/\s+/).filter(Boolean);
    const lineas = [];
    let actual = "";
    const empujar = (palabra) => {
        if (!palabra) return;
        if (cabe(palabra)) {
            actual = palabra;
            return;
        }
        let trozo = "";
        for (const letra of palabra) {
            if (trozo && !cabe(trozo + letra)) {
                lineas.push(trozo);
                trozo = letra;
            } else {
                trozo += letra;
            }
        }
        actual = trozo;
    };
    palabras.forEach((palabra) => {
        const candidato = actual ? `${actual} ${palabra}` : palabra;
        if (cabe(candidato)) actual = candidato;
        else {
            if (actual) lineas.push(actual);
            empujar(palabra);
        }
    });
    if (actual) lineas.push(actual);
    return lineas.length ? lineas : [""];
}

function medirTextoPdf(texto, negrita, tamano) {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${negrita ? 700 : 400} ${tamano}px Helvetica, Arial, sans-serif`;
    return ctx.measureText(texto).width;
}

function encajar(ancho, alto, maxAncho, maxAlto) {
    const escala = Math.min(maxAncho / Math.max(ancho, 1), maxAlto / Math.max(alto, 1));
    return { ancho: ancho * escala, alto: alto * escala };
}

function asegurarDiapositivas() {
    if (!Array.isArray(plan.diapositivas)) plan.diapositivas = [];
}

function diapositivaNueva(tipo, dia, ejercicioId) {
    return {
        tipo,
        titulo: "",
        texto: "",
        imagen: "",
        dia,
        ejercicioId,
    };
}

function agregarDiapositiva() {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    asegurarDiapositivas();
    if (plan.diapositivas.length >= TOPE_DIAPOSITIVAS) return;
    recordarPlan();
    plan.diapositivas.push(diapositivaNueva("libre", 0, 0));
    guardarPlan();
    pintarPresentacion();
    pintarHoja();
    const campos = document.querySelectorAll("#plan-diapositivas .plan-diapo input.plan-input");
    const ultimo = campos[campos.length - 1];
    if (ultimo) ultimo.focus();
}

function incluirDiaEnPresentacion(indice) {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    asegurarDiapositivas();
    if (!plan.dias[indice] || plan.diapositivas.length >= TOPE_DIAPOSITIVAS) return;
    plan.diapositivas.push(diapositivaNueva("dia", indice, 0));
    guardarPlan();
    pintarPresentacion();
}

function incluirEjercicioEnPresentacion(indiceDia, ejercicioId) {
    if (!sesionActual) {
        pedirCuenta();
        return;
    }
    asegurarDiapositivas();
    const dia = plan.dias[indiceDia];
    if (!dia || !dia.ejercicios.some((item) => item.id === ejercicioId)) return;
    if (plan.diapositivas.length >= TOPE_DIAPOSITIVAS) return;
    plan.diapositivas.push(diapositivaNueva("ejercicio", indiceDia, ejercicioId));
    guardarPlan();
    pintarPresentacion();
}

function moverDiapositiva(indice, delta) {
    asegurarDiapositivas();
    const destino = indice + delta;
    if (destino < 0 || destino >= plan.diapositivas.length) return;
    recordarPlan();
    const [slide] = plan.diapositivas.splice(indice, 1);
    plan.diapositivas.splice(destino, 0, slide);
    guardarPlan();
    pintarPresentacion();
    pintarHoja();
}

function quitarDiapositiva(indice) {
    asegurarDiapositivas();
    if (!plan.diapositivas[indice]) return;
    recordarPlan();
    plan.diapositivas.splice(indice, 1);
    const error = document.getElementById("plan-diapo-error");
    if (error) error.hidden = true;
    guardarPlan();
    pintarPresentacion();
    pintarHoja();
}

function ejercicioDeDiapositiva(slide) {
    const dia = plan.dias[slide.dia];
    if (dia) {
        const item = dia.ejercicios.find((ejercicio) => ejercicio.id === slide.ejercicioId);
        if (item) return { item };
    }
    for (const otro of plan.dias) {
        const item = otro.ejercicios.find((ejercicio) => ejercicio.id === slide.ejercicioId);
        if (item) return { item };
    }
    return null;
}

function imagenDiapositiva(slide, indice) {
    const t = traduccionesUI[idiomaActual];
    const caja = document.createElement("div");
    caja.className = "plan-fila__propia";
    if (slide.imagen) {
        const previa = document.createElement("img");
        previa.src = slide.imagen;
        previa.alt = slide.titulo || t.planTuImagen;
        caja.append(previa);
    }
    const etiqueta = document.createElement("label");
    etiqueta.className = "plan-subir";
    const archivo = document.createElement("input");
    archivo.type = "file";
    archivo.accept = "image/jpeg,image/png,image/webp,image/gif";
    archivo.setAttribute("aria-label", t.planSubirImagen);
    const span = document.createElement("span");
    span.textContent = t.planSubirImagen;
    etiqueta.append(archivo, span);
    archivo.addEventListener("change", (evento) => elegirImagenDiapositiva(evento, indice));
    caja.append(etiqueta);
    if (slide.imagen) caja.append(botonPlan(t.planQuitarImagen, false, () => quitarImagenDiapositiva(indice)));
    return caja;
}

function tarjetaDiapositiva(slide, indice) {
    const t = traduccionesUI[idiomaActual];
    const tarjeta = document.createElement("article");
    tarjeta.className = "plan-fila plan-diapo";
    if (slide.tipo === "dia") {
        const tipo = document.createElement("p");
        tipo.className = "plan-diapo__tipo";
        const dia = plan.dias[slide.dia];
        tipo.textContent = dia ? `${t.planDiapoDia}: ${nombreVisible(dia, slide.dia)}` : t.planDiapoPerdida;
        tarjeta.append(tipo);
    } else if (slide.tipo === "ejercicio") {
        const tipo = document.createElement("p");
        tipo.className = "plan-diapo__tipo";
        const hallado = ejercicioDeDiapositiva(slide);
        tipo.textContent = hallado
            ? `${t.planDiapoEjercicio}: ${tituloGuardado(hallado.item)}`
            : t.planDiapoPerdida;
        tarjeta.append(tipo);
    } else {
        const titulo = document.createElement("input");
        titulo.className = "plan-input";
        titulo.type = "text";
        titulo.maxLength = 80;
        titulo.placeholder = t.planDiapoTituloPh;
        titulo.setAttribute("aria-label", t.planDiapoTitulo);
        titulo.value = slide.titulo;
        titulo.addEventListener("input", () => {
            slide.titulo = titulo.value.slice(0, 80);
            guardarPlan();
        });
        const texto = document.createElement("textarea");
        texto.className = "plan-input";
        texto.maxLength = 500;
        texto.rows = 3;
        texto.placeholder = t.planDiapoTextoPh;
        texto.setAttribute("aria-label", t.planDiapoTexto);
        texto.value = slide.texto;
        texto.addEventListener("input", () => {
            slide.texto = texto.value.slice(0, 500);
            guardarPlan();
        });
        tarjeta.append(titulo, texto, imagenDiapositiva(slide, indice));
    }
    const acciones = document.createElement("div");
    acciones.className = "plan-acciones";
    acciones.append(
        botonPlan(t.planSubir, indice === 0, () => moverDiapositiva(indice, -1)),
        botonPlan(t.planBajar, indice === plan.diapositivas.length - 1, () => moverDiapositiva(indice, 1)),
        botonPlan(t.planQuitar, false, () => quitarDiapositiva(indice)),
    );
    tarjeta.append(acciones);
    return tarjeta;
}

function pintarPresentacion() {
    const caja = document.getElementById("plan-diapositivas");
    const nueva = document.getElementById("plan-diapo-nueva");
    if (!caja) return;
    asegurarDiapositivas();
    const t = traduccionesUI[idiomaActual];
    const lleno = plan.diapositivas.length >= TOPE_DIAPOSITIVAS;
    if (nueva) nueva.disabled = lleno;
    caja.replaceChildren();

    if (plan.dias.length) {
        const diasFila = document.createElement("div");
        diasFila.className = "plan-presentacion__fila";
        const dias = document.createElement("select");
        dias.className = "plan-input";
        dias.setAttribute("aria-label", t.planIncluirDia);
        plan.dias.forEach((dia, indice) => {
            const opcion = document.createElement("option");
            opcion.value = String(indice);
            opcion.textContent = nombreVisible(dia, indice);
            dias.append(opcion);
        });
        const incluirDia = document.createElement("button");
        incluirDia.type = "button";
        incluirDia.className = "plan-accion";
        incluirDia.textContent = t.planIncluirDia;
        incluirDia.disabled = lleno;
        incluirDia.addEventListener("click", () => incluirDiaEnPresentacion(Number(dias.value)));
        diasFila.append(dias, incluirDia);
        caja.append(diasFila);

        const ejercicios = [];
        plan.dias.forEach((dia, indiceDia) => {
            dia.ejercicios.forEach((item) => {
                ejercicios.push({
                    indiceDia,
                    id: item.id,
                    etiqueta: `${nombreVisible(dia, indiceDia)} · ${tituloGuardado(item)}`,
                });
            });
        });
        if (ejercicios.length) {
            const ejFila = document.createElement("div");
            ejFila.className = "plan-presentacion__fila";
            const lista = document.createElement("select");
            lista.className = "plan-input";
            lista.setAttribute("aria-label", t.planIncluirEjercicio);
            ejercicios.forEach((entrada, indice) => {
                const opcion = document.createElement("option");
                opcion.value = String(indice);
                opcion.textContent = entrada.etiqueta;
                lista.append(opcion);
            });
            const incluirEjercicio = document.createElement("button");
            incluirEjercicio.type = "button";
            incluirEjercicio.className = "plan-accion";
            incluirEjercicio.textContent = t.planIncluirEjercicio;
            incluirEjercicio.disabled = lleno;
            incluirEjercicio.addEventListener("click", () => {
                const entrada = ejercicios[Number(lista.value)];
                if (entrada) incluirEjercicioEnPresentacion(entrada.indiceDia, entrada.id);
            });
            ejFila.append(lista, incluirEjercicio);
            caja.append(ejFila);
        }
    }

    if (!plan.diapositivas.length) {
        const vacio = document.createElement("p");
        vacio.className = "plan-vacio";
        vacio.textContent = t.planDiapoVacio;
        caja.append(vacio);
        return;
    }
    plan.diapositivas.forEach((slide, indice) => {
        caja.append(tarjetaDiapositiva(slide, indice));
    });
}

async function elegirImagenDiapositiva(evento, indice) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    const error = document.getElementById("plan-diapo-error");
    const t = traduccionesUI[idiomaActual];
    asegurarDiapositivas();
    if (!archivo || !plan.diapositivas[indice]) return;
    try {
        const data = await comprimirImagen(archivo, { maxLado: 900, tope: 140_000 });
        if (!data) {
            if (error) {
                error.hidden = false;
                error.textContent = t.planImagenGrande;
            }
            return;
        }
        if (error) error.hidden = true;
        plan.diapositivas[indice].imagen = data;
        guardarPlan();
        pintarPresentacion();
    } catch {
        if (error) {
            error.hidden = false;
            error.textContent = t.planImagenMala;
        }
    }
}

function quitarImagenDiapositiva(indice) {
    asegurarDiapositivas();
    if (!plan.diapositivas[indice]) return;
    plan.diapositivas[indice].imagen = "";
    const error = document.getElementById("plan-diapo-error");
    if (error) error.hidden = true;
    guardarPlan();
    pintarPresentacion();
}

async function bloqueLogo() {
    if (!plan.logo) return null;
    try {
        const logo = await cargarImagen(plan.logo);
        const anchoPx = logo.naturalWidth || logo.width;
        const altoPx = logo.naturalHeight || logo.height;
        const caja = encajar(anchoPx, altoPx, 160, 64);
        return {
            tipo: "logo",
            jpeg: bytesDeDataUrl(plan.logo),
            pxAncho: anchoPx,
            pxAlto: altoPx,
            ancho: caja.ancho,
            alto: caja.alto,
        };
    } catch {
        return null;
    }
}

async function bloqueImagenSuelta(dataUrl, maxAncho, maxAlto) {
    try {
        const imagen = await cargarImagen(dataUrl);
        const anchoPx = imagen.naturalWidth || imagen.width;
        const altoPx = imagen.naturalHeight || imagen.height;
        const caja = encajar(anchoPx, altoPx, maxAncho, maxAlto);
        return {
            jpeg: bytesDeDataUrl(dataUrl),
            pxAncho: anchoPx,
            pxAlto: altoPx,
            ancho: caja.ancho,
            alto: caja.alto,
        };
    } catch {
        return null;
    }
}

async function bloquesDelPlan() {
    const t = traduccionesUI[idiomaActual];
    const bloques = [];
    const logo = await bloqueLogo();
    if (logo) bloques.push(logo);
    bloques.push({ tipo: "titulo", texto: t.planTitulo });
    const paciente = textoPlano(plan.paciente, 80);
    const info = textoPlano(plan.pacienteInfo, 400);
    if (paciente || info) {
        bloques.push({ tipo: "etiqueta", texto: t.planPaciente });
        if (paciente) bloques.push({ tipo: "paciente", texto: paciente });
        info.split("\n").map((linea) => linea.trim()).filter(Boolean).forEach((linea) => {
            bloques.push({ tipo: "info", texto: linea });
        });
    }
    if (plan.imagen) {
        try {
            const propia = await cargarImagen(plan.imagen);
            const caja = encajar(propia.naturalWidth || propia.width, propia.naturalHeight || propia.height, 220, 200);
            bloques.push({
                tipo: "propia",
                jpeg: bytesDeDataUrl(plan.imagen),
                pxAncho: propia.naturalWidth || propia.width,
                pxAlto: propia.naturalHeight || propia.height,
                ancho: caja.ancho,
                alto: caja.alto,
                texto: t.planTuImagen,
            });
        } catch {
            /* la rutina se imprime igual si la foto ya no se puede leer */
        }
    }
    const materiales = await materialesFigura();
    const sexo = plan.figura === "hombre" ? "hombre" : "mujer";
    for (const [indice, dia] of plan.dias.entries()) {
        bloques.push({ tipo: "dia", texto: nombreVisible(dia, indice) });
        for (const [numero, item] of dia.ejercicios.entries()) {
            bloques.push({ tipo: "ejercicio", texto: `${numero + 1}. ${tituloGuardado(item)}` });
            const lado = await bloqueLadoEjercicio(item, materiales, sexo);
            if (lado) bloques.push(lado);
            const nota = String(item.nota || "").replace(/\s+/g, " ").trim();
            if (nota) bloques.push({ tipo: "nota", texto: nota });
        }
    }
    bloques.push(...await bloquesDeDiapositivas(materiales, sexo, logo));
    return bloques;
}

async function bloquesDeDiapositivas(materiales, sexo, logo) {
    const bloques = [];
    asegurarDiapositivas();
    for (const slide of plan.diapositivas) {
        if (slide.tipo === "dia") {
            const dia = plan.dias[slide.dia];
            if (!dia) continue;
            bloques.push({ tipo: "salto" });
            if (logo) bloques.push(logo);
            bloques.push({ tipo: "diapoTitulo", texto: nombreVisible(dia, slide.dia) });
            for (const [numero, item] of dia.ejercicios.entries()) {
                bloques.push({ tipo: "ejercicio", texto: `${numero + 1}. ${tituloGuardado(item)}` });
                const lado = await bloqueLadoEjercicio(item, materiales, sexo);
                if (lado) bloques.push(lado);
                const nota = String(item.nota || "").replace(/\s+/g, " ").trim();
                if (nota) bloques.push({ tipo: "nota", texto: nota });
            }
            continue;
        }
        if (slide.tipo === "ejercicio") {
            const hallado = ejercicioDeDiapositiva(slide);
            if (!hallado) continue;
            bloques.push({ tipo: "salto" });
            if (logo) bloques.push(logo);
            bloques.push({ tipo: "diapoTitulo", texto: tituloGuardado(hallado.item) });
            const lado = await bloqueLadoEjercicio(hallado.item, materiales, sexo);
            if (lado) bloques.push(lado);
            const nota = String(hallado.item.nota || "").replace(/\s+/g, " ").trim();
            if (nota) bloques.push({ tipo: "nota", texto: nota });
            continue;
        }
        const titulo = textoPlano(slide.titulo, 80);
        const lineas = textoPlano(slide.texto, 500).split("\n").map((linea) => linea.trim()).filter(Boolean);
        if (!titulo && !lineas.length && !slide.imagen) continue;
        bloques.push({ tipo: "salto" });
        if (logo) bloques.push(logo);
        if (titulo) bloques.push({ tipo: "diapoTitulo", texto: titulo });
        lineas.forEach((linea) => bloques.push({ tipo: "diapoTexto", texto: linea }));
        if (slide.imagen) {
            const imagen = await bloqueImagenSuelta(slide.imagen, 460, 340);
            if (imagen) bloques.push({ tipo: "diapoImagen", ...imagen });
        }
    }
    return bloques;
}

async function bloqueLadoEjercicio(item, materiales, sexo) {
    const t = traduccionesUI[idiomaActual];
    const piezas = [];
    if (item.imagen) {
        try {
            const propia = await cargarImagen(item.imagen);
            const caja = encajar(
                propia.naturalWidth || propia.width,
                propia.naturalHeight || propia.height,
                160,
                150,
            );
            piezas.push({
                jpeg: bytesDeDataUrl(item.imagen),
                pxAncho: propia.naturalWidth || propia.width,
                pxAlto: propia.naturalHeight || propia.height,
                ancho: caja.ancho,
                alto: caja.alto,
                pie: t.planTuImagen,
            });
        } catch {
            /* si la foto propia no carga, la página sigue con el texto del ejercicio */
        }
        return piezas.length ? { tipo: "lado", piezas } : null;
    }
    if (materiales) {
        const marcas = marcasDelDia({ ejercicios: [item] }, materiales.zonaMuscular);
        if (marcas.length) {
            try {
                const frente = await jpegFigura(sexo, "frente", marcas, materiales.atlas, 420);
                const espalda = await jpegFigura(sexo, "espalda", marcas, materiales.atlas, 420);
                const ancho = 78;
                piezas.push({
                    ...frente,
                    ancho,
                    alto: ancho * frente.pxAlto / frente.pxAncho,
                    pie: t.planFrente,
                });
                piezas.push({
                    ...espalda,
                    ancho,
                    alto: ancho * espalda.pxAlto / espalda.pxAncho,
                    pie: t.planEspalda,
                });
            } catch {
                /* el ejercicio sigue en la lista si el atlas no carga */
            }
        }
    }
    return piezas.length ? { tipo: "lado", piezas } : null;
}

function paginasDelPlan(bloques) {
    const paginas = [[]];
    let y = PDF_TOPE;
    const nueva = () => {
        paginas.push([]);
        y = PDF_TOPE;
    };
    bloques.forEach((bloque, indice) => {
        if (bloque.tipo === "salto") {
            if (paginas.at(-1).length) nueva();
            return;
        }
        if (bloque.tipo === "logo") {
            const necesario = bloque.alto + 16;
            if (paginas.at(-1).length && y - necesario < PDF_MARGEN_INF) nueva();
            y -= bloque.alto;
            paginas.at(-1).push({
                jpeg: bloque.jpeg,
                pxAncho: bloque.pxAncho,
                pxAlto: bloque.pxAlto,
                x: (PDF_ANCHO - bloque.ancho) / 2,
                y,
                ancho: bloque.ancho,
                alto: bloque.alto,
            });
            y -= 14;
            return;
        }
        if (bloque.tipo === "propia") {
            const necesario = (paginas.at(-1).length ? 10 : 0) + bloque.alto + 28;
            if (paginas.at(-1).length && y - necesario < PDF_MARGEN_INF) nueva();
            if (paginas.at(-1).length) y -= 10;
            y -= bloque.alto;
            paginas.at(-1).push({
                jpeg: bloque.jpeg,
                pxAncho: bloque.pxAncho,
                pxAlto: bloque.pxAlto,
                x: PDF_MARGEN_X,
                y,
                ancho: bloque.ancho,
                alto: bloque.alto,
            });
            y -= 14;
            paginas.at(-1).push({
                font: "F1", size: 9, x: PDF_MARGEN_X, y, color: "0.35 0.35 0.35", texto: bloque.texto,
            });
            y -= 16;
            return;
        }
        if (bloque.tipo === "diapoImagen") {
            const necesario = (paginas.at(-1).length ? 12 : 0) + bloque.alto + 16;
            if (paginas.at(-1).length && y - necesario < PDF_MARGEN_INF) nueva();
            if (paginas.at(-1).length) y -= 12;
            y -= bloque.alto;
            paginas.at(-1).push({
                jpeg: bloque.jpeg,
                pxAncho: bloque.pxAncho,
                pxAlto: bloque.pxAlto,
                x: (PDF_ANCHO - bloque.ancho) / 2,
                y,
                ancho: bloque.ancho,
                alto: bloque.alto,
            });
            y -= 16;
            return;
        }
        if (bloque.tipo === "lado") {
            const alto = Math.max(...bloque.piezas.map((pieza) => pieza.alto));
            const necesario = (paginas.at(-1).length ? 6 : 0) + alto + 28;
            if (paginas.at(-1).length && y - necesario < PDF_MARGEN_INF) nueva();
            if (paginas.at(-1).length) y -= 6;
            y -= alto;
            const base = y;
            let x = PDF_MARGEN_X;
            bloque.piezas.forEach((pieza) => {
                paginas.at(-1).push({
                    jpeg: pieza.jpeg,
                    pxAncho: pieza.pxAncho,
                    pxAlto: pieza.pxAlto,
                    x,
                    y: base + (alto - pieza.alto),
                    ancho: pieza.ancho,
                    alto: pieza.alto,
                });
                paginas.at(-1).push({
                    font: "F1",
                    size: 9,
                    x: x + Math.max(0, (pieza.ancho - medirTextoPdf(pieza.pie, false, 9)) / 2),
                    y: base - 12,
                    color: "0.35 0.35 0.35",
                    texto: pieza.pie,
                });
                x += pieza.ancho + 12;
            });
            y = base - 28;
            return;
        }
        const estilo = PDF_ESTILO[bloque.tipo];
        const sangria = estilo.indent || 0;
        const lineas = partirTextoPdf(
            bloque.texto,
            estilo.font === "F2",
            estilo.size,
            PDF_ANCHO - PDF_MARGEN_X * 2 - sangria,
        );
        const altoTexto = (paginas.at(-1).length ? estilo.gapBefore : 0) + lineas.length * estilo.leading;
        let reserva = 0;
        const siguiente = bloques[indice + 1];
        if (bloque.tipo === "ejercicio" && siguiente && siguiente.tipo === "lado") {
            reserva = 6 + Math.max(...siguiente.piezas.map((pieza) => pieza.alto)) + 28;
        } else if (bloque.tipo === "dia") {
            reserva = estilo.leading;
        }
        if (paginas.at(-1).length && y - altoTexto - reserva < PDF_MARGEN_INF) nueva();
        if (paginas.at(-1).length) y -= estilo.gapBefore;
        lineas.forEach((linea) => {
            if (paginas.at(-1).length && y < PDF_MARGEN_INF) nueva();
            const medida = medirTextoPdf(linea, estilo.font === "F2", estilo.size);
            const x = estilo.centro
                ? Math.max(PDF_MARGEN_X, (PDF_ANCHO - medida) / 2)
                : PDF_MARGEN_X + sangria;
            paginas.at(-1).push({
                font: estilo.font,
                size: estilo.size,
                x,
                y,
                color: estilo.color,
                texto: linea,
            });
            y -= estilo.leading;
        });
        if (bloque.tipo === "titulo" || bloque.tipo === "diapoTitulo") {
            y -= 4;
            paginas.at(-1).push({ linea: true, x1: PDF_MARGEN_X, x2: PDF_ANCHO - PDF_MARGEN_X, y });
            y -= 12;
        }
    });
    if (paginas.length > 1) {
        paginas.forEach((pagina, indice) => {
            pagina.push({
                font: "F1",
                size: 9,
                x: PDF_ANCHO - PDF_MARGEN_X - 24,
                y: 28,
                color: "0.4 0.4 0.4",
                texto: `${indice + 1} / ${paginas.length}`,
            });
        });
    }
    return paginas;
}

function literalPdf(texto) {
    let salida = "(";
    for (const letra of String(texto)) {
        const codigo = letra.codePointAt(0);
        let byte = 63;
        if ((codigo >= 32 && codigo <= 126) || (codigo >= 160 && codigo <= 255)) byte = codigo;
        else if (WIN_ANSI_EXTRA[letra] != null) byte = WIN_ANSI_EXTRA[letra];
        if (byte === 40 || byte === 41 || byte === 92) salida += `\\${String.fromCharCode(byte)}`;
        else if (byte < 32 || byte > 126) salida += `\\${byte.toString(8).padStart(3, "0")}`;
        else salida += String.fromCharCode(byte);
    }
    return `${salida})`;
}

function comandoPdf(item) {
    if (item.linea) {
        const color = item.color || "0.75 0.75 0.75";
        return `${item.x1} ${item.y} m ${item.x2} ${item.y} l ${color} RG ${item.grosor || 0.6} w S\n`;
    }
    if (item.jpeg) {
        const n = (valor) => Math.round(valor * 100) / 100;
        return `q\n${n(item.ancho)} 0 0 ${n(item.alto)} ${n(item.x)} ${n(item.y)} cm\n/${item.nombre} Do\nQ\n`;
    }
    return `BT /${item.font} ${item.size} Tf ${item.color} rg 1 0 0 1 ${item.x} ${item.y} Tm ${literalPdf(item.texto)} Tj ET\n`;
}

function bytesAscii(texto) {
    const bytes = new Uint8Array(texto.length);
    for (let i = 0; i < texto.length; i += 1) bytes[i] = texto.charCodeAt(i) & 255;
    return bytes;
}

function unirBytes(partes) {
    const salida = new Uint8Array(partes.reduce((total, parte) => total + parte.length, 0));
    let offset = 0;
    partes.forEach((parte) => {
        salida.set(parte, offset);
        offset += parte.length;
    });
    return salida;
}

function documentoPdf(paginas) {
    const cuerpos = [];
    const agregar = (contenido) => {
        cuerpos.push(typeof contenido === "string" ? bytesAscii(contenido) : contenido);
        return cuerpos.length;
    };
    agregar("<< /Type /Catalog /Pages 2 0 R >>");
    agregar("");
    agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const hijos = paginas.map((comandos) => {
        const imagenes = [];
        const flujo = bytesAscii(comandos.map((item) => {
            if (!item.jpeg) return comandoPdf(item);
            const nombre = `Im${imagenes.length}`;
            imagenes.push(item);
            return comandoPdf({ ...item, nombre });
        }).join(""));
        const idFlujo = agregar(unirBytes([
            bytesAscii(`<< /Length ${flujo.length} >>\nstream\n`),
            flujo,
            bytesAscii("\nendstream"),
        ]));
        const recursos = imagenes.map((item, i) => {
            const id = agregar(unirBytes([
                bytesAscii(`<< /Type /XObject /Subtype /Image /Width ${item.pxAncho} /Height ${item.pxAlto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${item.jpeg.length} >>\nstream\n`),
                item.jpeg,
                bytesAscii("\nendstream"),
            ]));
            return `/Im${i} ${id} 0 R`;
        });
        const xobject = recursos.length ? ` /XObject << ${recursos.join(" ")} >>` : "";
        return agregar(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_ANCHO} ${PDF_ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobject} >> /Contents ${idFlujo} 0 R >>`);
    });
    cuerpos[1] = bytesAscii(`<< /Type /Pages /Kids [${hijos.map((id) => `${id} 0 R`).join(" ")}] /Count ${hijos.length} >>`);
    const partes = [bytesAscii("%PDF-1.4\n")];
    const offsets = [0];
    let cursor = partes[0].length;
    cuerpos.forEach((cuerpo, indice) => {
        offsets.push(cursor);
        const envuelto = unirBytes([
            bytesAscii(`${indice + 1} 0 obj\n`),
            cuerpo,
            bytesAscii("\nendobj\n"),
        ]);
        partes.push(envuelto);
        cursor += envuelto.length;
    });
    let tabla = `xref\n0 ${cuerpos.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => {
        tabla += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    tabla += `trailer\n<< /Size ${cuerpos.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF`;
    partes.push(bytesAscii(tabla));
    return unirBytes(partes);
}

async function agregarMarca(paginas) {
    let imagen = null;
    try {
        const marca = await cargarImagen("/logo.png");
        const altoPx = 64;
        const anchoPx = Math.max(1, Math.round(altoPx * (marca.width / marca.height)));
        const canvas = document.createElement("canvas");
        canvas.width = anchoPx;
        canvas.height = altoPx;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, anchoPx, altoPx);
        ctx.globalAlpha = 0.55;
        ctx.drawImage(marca, 0, 0, anchoPx, altoPx);
        imagen = {
            jpeg: bytesDeDataUrl(canvas.toDataURL("image/jpeg", 0.86)),
            pxAncho: anchoPx,
            pxAlto: altoPx,
        };
    } catch {
        imagen = null;
    }
    const texto = "Cyber-HUD";
    const anchoTexto = medirTextoPdf(texto, false, 8);
    const alto = 18;
    const ancho = imagen ? alto * imagen.pxAncho / imagen.pxAlto : 0;
    const total = ancho + (imagen ? 6 : 0) + anchoTexto;
    const x0 = (PDF_ANCHO - total) / 2;
    paginas.forEach((pagina) => {
        if (imagen) {
            pagina.push({
                jpeg: imagen.jpeg,
                pxAncho: imagen.pxAncho,
                pxAlto: imagen.pxAlto,
                x: x0,
                y: 16,
                ancho,
                alto,
            });
        }
        pagina.push({
            font: "F1",
            size: 8,
            x: x0 + ancho + (imagen ? 6 : 0),
            y: 20,
            color: "0.62 0.66 0.7",
            texto,
        });
    });
    return paginas;
}

const HOJA_X = 40;
let HOJA_TOPE = 548;
let HOJA_PISO = 48;

function aplicarOrientacionPdf() {
    const vertical = plan.orientacion === "vertical";
    PDF_ANCHO = vertical ? 595 : 842;
    PDF_ALTO = vertical ? 842 : 595;
    HOJA_TOPE = vertical ? 780 : 548;
    HOJA_PISO = vertical ? 58 : 48;
}

function escribirPdf(pagina, x, y, texto, fuente, tamano, color) {
    pagina.push({ font: fuente, size: tamano, x, y, color, texto });
}

async function cabezaHoja(pagina, portada) {
    let y = HOJA_TOPE;
    let xTexto = HOJA_X;
    const logo = await bloqueLogo();
    if (logo) {
        const caja = encajar(logo.pxAncho, logo.pxAlto, 120, 30);
        pagina.push({
            jpeg: logo.jpeg,
            pxAncho: logo.pxAncho,
            pxAlto: logo.pxAlto,
            x: HOJA_X,
            y: y - caja.alto,
            ancho: caja.ancho,
            alto: caja.alto,
        });
        xTexto = HOJA_X + caja.ancho + 12;
    }
    escribirPdf(pagina, xTexto, y - 12, nombreEntrenamiento(), "F2", 15, "0.06 0.13 0.17");
    const paciente = textoPlano(plan.paciente, 80);
    if (paciente) escribirPdf(pagina, xTexto, y - 26, paciente, "F1", 9, "0.24 0.30 0.37");
    y -= 38;
    pagina.push({
        linea: true,
        x1: HOJA_X,
        x2: PDF_ANCHO - HOJA_X,
        y,
        color: "0.08 0.83 0.90",
        grosor: 1.4,
    });
    y -= 18;
    if (!portada) return y;
    const info = textoPlano(plan.pacienteInfo, 400);
    const ancho = PDF_ANCHO - HOJA_X * 2;
    info.split("\n").map((linea) => linea.trim()).filter(Boolean).forEach((linea) => {
        partirTextoPdf(linea, false, 9, ancho).forEach((trozo) => {
            escribirPdf(pagina, HOJA_X, y, trozo, "F1", 9, "0.24 0.30 0.37");
            y -= 12;
        });
    });
    if (plan.imagen) {
        const imagen = await bloqueImagenSuelta(plan.imagen, 180, 70);
        if (imagen) {
            y -= imagen.alto;
            pagina.push({ ...imagen, x: HOJA_X, y });
            y -= 12;
        }
    }
    return y;
}

async function prepararEjercicioPdf(item, numero, materiales, sexo) {
    const ancho = PDF_ANCHO - HOJA_X * 2;
    const titulos = partirTextoPdf(`${numero + 1}. ${tituloGuardado(item)}`, true, 11, ancho);
    const carga = cargaVisible(item);
    const cargas = carga ? partirTextoPdf(carga, false, 9, ancho) : [];
    const nota = String(item.nota || "").replace(/\s+/g, " ").trim();
    const notas = nota ? partirTextoPdf(nota, false, 9, ancho) : [];
    const lado = await bloqueLadoEjercicio(item, materiales, sexo);
    let imagenAlto = 0;
    if (lado) {
        lado.piezas.forEach((pieza) => {
            const escala = Math.min(1, 62 / pieza.alto, 86 / pieza.ancho);
            pieza.ancho *= escala;
            pieza.alto *= escala;
        });
        imagenAlto = Math.max(...lado.piezas.map((pieza) => pieza.alto)) + 8;
    }
    const alto = 6 + titulos.length * 14 + cargas.length * 12 + notas.length * 12 + imagenAlto;
    return { titulos, cargas, notas, lado, alto };
}

function pintarEjercicioPdf(pagina, y, bloque) {
    bloque.titulos.forEach((linea) => {
        escribirPdf(pagina, HOJA_X, y, linea, "F2", 11, "0.09 0.13 0.18");
        y -= 14;
    });
    bloque.cargas.forEach((linea) => {
        escribirPdf(pagina, HOJA_X, y, linea, "F1", 9, "0.04 0.43 0.47");
        y -= 12;
    });
    bloque.notas.forEach((linea) => {
        escribirPdf(pagina, HOJA_X, y, linea, "F1", 9, "0.24 0.30 0.37");
        y -= 12;
    });
    if (bloque.lado) {
        const alto = Math.max(...bloque.lado.piezas.map((pieza) => pieza.alto));
        y -= alto;
        let x = HOJA_X;
        bloque.lado.piezas.forEach((pieza) => {
            pagina.push({
                jpeg: pieza.jpeg,
                pxAncho: pieza.pxAncho,
                pxAlto: pieza.pxAlto,
                x,
                y,
                ancho: pieza.ancho,
                alto: pieza.alto,
            });
            x += pieza.ancho + 8;
        });
        y -= 8;
    }
    return y - 8;
}

async function volcarDiaPdf(paginas, dia, indice, portada, materiales, sexo) {
    let pagina = [];
    paginas.push(pagina);
    let y = await cabezaHoja(pagina, portada);
    const titulo = nombreVisible(dia, indice);
    const ponerTitulo = () => {
        escribirPdf(pagina, HOJA_X, y, titulo, "F2", 12, "0.04 0.43 0.47");
        y -= 18;
    };
    ponerTitulo();
    for (let numero = 0; numero < dia.ejercicios.length; numero += 1) {
        const bloque = await prepararEjercicioPdf(dia.ejercicios[numero], numero, materiales, sexo);
        if (y - bloque.alto < HOJA_PISO) {
            pagina = [];
            paginas.push(pagina);
            y = await cabezaHoja(pagina, false);
            ponerTitulo();
        }
        y = pintarEjercicioPdf(pagina, y, bloque);
    }
}

async function volcarDiapositivasPdf(paginas, materiales, sexo) {
    asegurarDiapositivas();
    for (const slide of plan.diapositivas) {
        if (slide.tipo === "ejercicio") {
            const hallado = ejercicioDeDiapositiva(slide);
            if (!hallado) continue;
            const pagina = [];
            paginas.push(pagina);
            let y = await cabezaHoja(pagina, false);
            const bloque = await prepararEjercicioPdf(hallado.item, 0, materiales, sexo);
            pintarEjercicioPdf(pagina, y, bloque);
            continue;
        }
        if (slide.tipo !== "libre") continue;
        const titulo = textoPlano(slide.titulo, 80);
        const lineas = textoPlano(slide.texto, 500).split("\n").map((linea) => linea.trim()).filter(Boolean);
        if (!titulo && !lineas.length && !slide.imagen) continue;
        const pagina = [];
        paginas.push(pagina);
        let y = await cabezaHoja(pagina, false);
        const ancho = PDF_ANCHO - HOJA_X * 2;
        if (titulo) {
            partirTextoPdf(titulo, true, 18, ancho).forEach((linea) => {
                escribirPdf(pagina, HOJA_X, y, linea, "F2", 18, "0.06 0.13 0.17");
                y -= 22;
            });
            y -= 6;
        }
        lineas.forEach((linea) => {
            partirTextoPdf(linea, false, 12, ancho).forEach((trozo) => {
                if (y < HOJA_PISO) return;
                escribirPdf(pagina, HOJA_X, y, trozo, "F1", 12, "0.12 0.16 0.2");
                y -= 16;
            });
        });
        if (slide.imagen && y - 40 > HOJA_PISO) {
            const imagen = await bloqueImagenSuelta(slide.imagen, ancho, Math.max(40, y - HOJA_PISO));
            if (imagen) {
                y -= imagen.alto;
                pagina.push({ ...imagen, x: (PDF_ANCHO - imagen.ancho) / 2, y });
            }
        }
    }
}

function numerarHojas(paginas) {
    const nombre = nombreEntrenamiento();
    paginas.forEach((pagina, indice) => {
        const marca = `${indice + 1} / ${paginas.length}`;
        escribirPdf(pagina, HOJA_X, 30, nombre, "F1", 8, "0.42 0.48 0.54");
        escribirPdf(
            pagina,
            PDF_ANCHO - HOJA_X - medirTextoPdf(marca, false, 8),
            30,
            marca,
            "F1",
            8,
            "0.42 0.48 0.54",
        );
    });
}

async function paginasDeLaHoja(entradas, conDiapositivas) {
    aplicarOrientacionPdf();
    const materiales = await materialesFigura();
    const sexo = plan.figura === "hombre" ? "hombre" : "mujer";
    const paginas = [];
    for (let i = 0; i < entradas.length; i += 1) {
        await volcarDiaPdf(paginas, entradas[i].dia, entradas[i].indice, i === 0, materiales, sexo);
    }
    if (conDiapositivas) await volcarDiapositivasPdf(paginas, materiales, sexo);
    if (!paginas.length) {
        const vacia = [];
        await cabezaHoja(vacia, true);
        paginas.push(vacia);
    }
    numerarHojas(paginas);
    return paginas;
}

function archivoDiaPdf() {
    const dia = diaActivo();
    const limpio = dia ? nombreVisible(dia, plan.diaActivo).replace(/[\\/:*?"<>|]+/g, "").trim() : "";
    return `${limpio || "dia"}.pdf`;
}

async function descargarPlanPdf(evento) {
    const soloDia = Boolean(evento && evento.currentTarget && evento.currentTarget.id === "plan-pdf-dia");
    if (pdfEnCurso || !plan.dias.length) return;
    pdfEnCurso = true;
    const botones = document.querySelectorAll("#plan-pdf, #plan-pdf-dia");
    botones.forEach((boton) => {
        boton.disabled = true;
    });
    try {
        const entradas = soloDia
            ? [{ dia: plan.dias[plan.diaActivo], indice: plan.diaActivo }].filter((entrada) => entrada.dia)
            : plan.dias.map((dia, indice) => ({ dia, indice }));
        const archivo = documentoPdf(await agregarMarca(await paginasDeLaHoja(entradas, !soloDia)));
        const enlace = document.createElement("a");
        const url = URL.createObjectURL(new Blob([archivo], { type: "application/pdf" }));
        enlace.href = url;
        enlace.download = soloDia
            ? archivoDiaPdf()
            : (idiomaActual === "EN" ? "routine.pdf" : "rutina.pdf");
        document.body.append(enlace);
        enlace.click();
        enlace.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
        pdfEnCurso = false;
        botones.forEach((boton) => {
            boton.disabled = false;
        });
    }
}

function inicializarPlan() {
    const crear = document.getElementById("menu-crear-rutina");
    const otroDia = document.getElementById("plan-agregar-dia");
    if (!crear || crear.dataset.ready) return;
    crear.dataset.ready = "true";
    crear.addEventListener("click", crearRutina);
    const pdf = document.getElementById("plan-pdf");
    if (pdf) pdf.addEventListener("click", descargarPlanPdf);
    const pdfDia = document.getElementById("plan-pdf-dia");
    if (pdfDia) pdfDia.addEventListener("click", descargarPlanPdf);
    const diapositiva = document.getElementById("plan-diapo-nueva");
    if (diapositiva) diapositiva.addEventListener("click", agregarDiapositiva);
    const archivo = document.getElementById("plan-imagen-archivo");
    if (archivo) archivo.addEventListener("change", elegirImagenPropia);
    const quitarImagen = document.getElementById("plan-imagen-quitar");
    if (quitarImagen) quitarImagen.addEventListener("click", quitarImagenPropia);
    const logo = document.getElementById("plan-logo-archivo");
    if (logo) logo.addEventListener("change", elegirLogo);
    const quitarLogoBtn = document.getElementById("plan-logo-quitar");
    if (quitarLogoBtn) quitarLogoBtn.addEventListener("click", quitarLogo);
    const paciente = document.getElementById("plan-paciente");
    const pacienteInfo = document.getElementById("plan-paciente-info");
    if (paciente) {
        paciente.addEventListener("focus", recordarPlan);
        paciente.addEventListener("input", () => escribirPaciente(paciente));
    }
    if (pacienteInfo) {
        pacienteInfo.addEventListener("focus", recordarPlan);
        pacienteInfo.addEventListener("input", () => escribirObjetivo(pacienteInfo));
    }
    const entrenamiento = document.getElementById("plan-entrenamiento");
    if (entrenamiento) {
        entrenamiento.addEventListener("focus", recordarPlan);
        entrenamiento.addEventListener("input", () => escribirNombreRutina(entrenamiento));
    }
    const deshacer = document.getElementById("plan-deshacer");
    if (deshacer) deshacer.addEventListener("click", deshacerPlan);
    const rehacer = document.getElementById("plan-rehacer");
    if (rehacer) rehacer.addEventListener("click", rehacerPlan);
    const texto = document.getElementById("plan-agregar-texto");
    if (texto) texto.addEventListener("click", agregarDiapositiva);
    const imagen = document.getElementById("plan-agregar-imagen");
    if (imagen) {
        imagen.addEventListener("click", () => {
            const elegido = document.querySelector(".plan-hoja-ejercicio.is-seleccionado input[type=file]");
            const archivo = elegido || document.getElementById("plan-imagen-archivo");
            if (archivo) archivo.click();
        });
    }
    const ejercicio = document.getElementById("plan-agregar-ejercicio");
    if (ejercicio) {
        ejercicio.addEventListener("click", () => {
            mostrarSeccion("ejercicios");
            abrirElegir();
        });
    }
    const plantillas = document.getElementById("plan-ir-plantillas");
    if (plantillas) plantillas.addEventListener("click", () => mostrarSeccion("plantillas"));
    document.querySelectorAll(".plan-riel__btn[data-seccion]").forEach((boton) => {
        boton.addEventListener("click", () => {
            if (boton.dataset.seccion === "ejercicios") cerrarElegir();
            mostrarSeccion(boton.dataset.seccion);
        });
    });
    const riel = document.getElementById("plan-riel-toggle");
    if (riel) {
        riel.addEventListener("click", () => {
            const panel = document.getElementById("plan-panel");
            if (!panel) return;
            if (pantallaEstrecha()) {
                panel.classList.toggle("is-capa-riel");
                return;
            }
            const cerrado = !panel.classList.contains("is-riel-cerrado");
            panel.classList.toggle("is-riel-cerrado", cerrado);
            riel.setAttribute("aria-pressed", String(cerrado));
        });
    }
    const anterior = document.getElementById("plan-pagina-anterior");
    if (anterior) anterior.addEventListener("click", () => irPaginaDocumento(-1));
    const siguiente = document.getElementById("plan-pagina-siguiente");
    if (siguiente) siguiente.addEventListener("click", () => irPaginaDocumento(1));
    const orientacion = document.getElementById("plan-orientacion");
    if (orientacion) {
        orientacion.addEventListener("click", () => {
            recordarPlan();
            plan.orientacion = plan.orientacion === "vertical" ? "horizontal" : "vertical";
            guardarPlan();
            pintarHoja();
        });
    }
    const guardar = document.getElementById("plan-guardar");
    if (guardar) guardar.addEventListener("click", guardarPlan);
    const vista = document.getElementById("plan-vista-impresion");
    if (vista) {
        vista.addEventListener("click", () => {
            const panel = document.getElementById("plan-panel");
            if (!panel) return;
            const activa = !panel.classList.contains("is-impresion");
            panel.classList.toggle("is-impresion", activa);
            vista.setAttribute("aria-pressed", String(activa));
        });
    }
    const panelToggle = document.getElementById("plan-panel-toggle");
    if (panelToggle) panelToggle.addEventListener("click", alternarPanelLateral);
    const zoomHoja = document.getElementById("plan-hoja-zoom");
    if (zoomHoja) zoomHoja.addEventListener("click", alternarHoja);
    const verHoja = document.getElementById("plan-ver-hoja");
    if (verHoja) verHoja.addEventListener("click", irAHoja);
    const verEditor = document.getElementById("plan-ver-editor");
    if (verEditor) verEditor.addEventListener("click", irAEditor);
    document.querySelectorAll("[data-figura]").forEach((boton) => {
        boton.addEventListener("click", () => elegirFigura(boton.dataset.figura));
    });
    if (otroDia) otroDia.addEventListener("click", agregarDia);
    const panel = document.getElementById("plan-panel");
    const cerrar = document.getElementById("plan-cerrar");
    if (cerrar) cerrar.addEventListener("click", cerrarPlan);
    const volver = document.getElementById("plan-volver");
    if (volver) volver.addEventListener("click", cerrarElegir);
    if (panel) {
        panel.addEventListener("click", (evento) => {
            if (evento.target === panel) cerrarPlan();
        });
        panel.addEventListener("keydown", (evento) => {
            if (!(evento.ctrlKey || evento.metaKey) || evento.key.toLowerCase() !== "z") return;
            evento.preventDefault();
            if (evento.shiftKey) rehacerPlan();
            else deshacerPlan();
        });
        panel.addEventListener("close", () => {
            if (eligiendo) cerrarElegir();
        });
    }
    pintarPlan();
}
let zonaActiva = "";
let equipoActivo = "";
let nivelActivo = "";
let listaEjerciciosActuales = [];
let ejercicioSeleccionado = null;
let catalogoAbort = null;

const ZONAS = [
    { id: "", es: "Todas", en: "All", icon: "todas" },
    { id: "abs_core", es: "Core / abs", en: "Core / abs", icon: "abs" },
    { id: "chest_upper", es: "Pecho", en: "Chest", icon: "chest" },
    { id: "shoulders", es: "Hombros", en: "Shoulders", icon: "shoulders" },
    { id: "biceps", es: "Bíceps", en: "Biceps", icon: "biceps" },
    { id: "triceps", es: "Tríceps", en: "Triceps", icon: "triceps" },
    { id: "lats_back", es: "Dorsales", en: "Lats", icon: "lats" },
    { id: "mid_back", es: "Espalda media", en: "Mid back", icon: "midback" },
    { id: "lower_back", es: "Lumbar", en: "Lower back", icon: "lumbar" },
    { id: "traps", es: "Trapecios", en: "Traps", icon: "traps" },
    { id: "quads", es: "Cuádriceps", en: "Quads", icon: "quads" },
    { id: "hamstrings", es: "Isquios", en: "Hamstrings", icon: "hams" },
    { id: "glutes", es: "Glúteos", en: "Glutes", icon: "glutes" },
    { id: "calves", es: "Gemelos", en: "Calves", icon: "calves" },
    { id: "hip_abductors", es: "Abductores", en: "Abductors", icon: "abductors" },
    { id: "hip_adductors", es: "Aductores", en: "Adductors", icon: "adductors" },
    { id: "forearms", es: "Antebrazos", en: "Forearms", icon: "forearms" },
    { id: "neck", es: "Cuello", en: "Neck", icon: "neck" },
];

const EQUIPOS = [
    { id: "", es: "Todos", en: "All" },
    { id: "Dumbbell", es: "Mancuerna", en: "Dumbbells", rim: true, icon: "dumbbell" },
    { id: "Body Only", es: "Cuerpo", en: "Bodyweight", rim: true, icon: "body" },
    { id: "Barbell", es: "Barra", en: "Barbell", rim: true, icon: "barbell" },
    { id: "Kettlebells", es: "Rusas", en: "Kettlebells", rim: true, icon: "kettle" },
    { id: "Cable", es: "Polea", en: "Cable", rim: true, icon: "cable" },
    { id: "Machine", es: "Máquina", en: "Machine", rim: true, icon: "machine" },
    { id: "Bands", es: "Bandas", en: "Bands", rim: true, icon: "bands" },
    { id: "Medicine Ball", es: "Balón", en: "Med ball", rim: true, icon: "ball" },
    { id: "Exercise Ball", es: "Fitball", en: "Fitball", icon: "ball" },
    { id: "E-Z Curl Bar", es: "Barra EZ", en: "EZ bar", icon: "barbell" },
    { id: "Foam Roll", es: "Foam", en: "Foam roll", icon: "foam" },
    { id: "Other", es: "Otro", en: "Other", icon: "other" },
    { id: "Ninguno", es: "Ninguno", en: "None", icon: "none" },
];

const NIVELES = [
    { id: "", es: "Todos", en: "All" },
    { id: "Beginner", es: "Principiante", en: "Beginner" },
    { id: "Intermediate", es: "Intermedio", en: "Intermediate" },
    { id: "Expert", es: "Experto", en: "Expert" },
];

const traduccionesUI = {
    ES: {
        placeholderBusq: "// BUSCAR EJERCICIO, ZONA O EQUIPO...",
        biocineticaTitle: "BIOCINÉTICA",
        biocineticaPick: "Selecciona tu grupo muscular",
        biocineticaDesc: "Elige un grupo para filtrar el catálogo. El mapa y las tarjetas van al mismo filtro.",
        muscleSeleccionado: "Seleccionado",
        muscleCount: "{n} opciones · 1 seleccionada",
        bodyFront: "Frente",
        bodyBack: "Espalda",
        catalogoTitle: "CATÁLOGO DE EJERCICIOS",
        safeGreenTitle: "MODO SAFE-GREEN",
        safeGreenDesc: "Inclusión real, no “modo fácil”. El primer filtro está diseñado para personas con movilidad reducida en el tren inferior: aísla 80 ejercicios donde el motor no son las piernas (ideales para silla de ruedas o poleas), eliminando falsos positivos como el press de gemelos sentado. El segundo filtro muestra exclusivamente estiramientos.\nNota: Esta herramienta clasifica datos técnicos y no sustituye el consejo médico profesional.",
        chkSentada: "Sin usar las piernas (silla / polea sentada)",
        badgeSentado: "SENTADO",
        badgeSinPiernas: "SIN PIERNAS",
        chkImpacto: "Solo estiramientos",
        lblZona: "ZONA",
        lblEquipo: "EQUIPO",
        equipTodos: "Seleccionar todo",
        equipTodosCentro: "Todos los equipos",
        equipReset: "Restablecer",
        lblNivel: "NIVEL",
        badgeBajoImpacto: "BAJO IMPACTO",
        sinResultados: "No se encontraron ejercicios con esos filtros.",
        cargando: "Consultando catálogo…",
        errorConexion: "No hay conexión con la API. Arranca el backend y recarga.",
        skipCatalog: "Saltar al catálogo",
        langGroup: "Idioma",
        lblBusqueda: "Buscar ejercicios",
        paginationNav: "Paginación",
        pageGo: "Ir a la página",
        pagePrev: "Página anterior",
        pageNext: "Página siguiente",
        abrirFicha: "Abrir ficha",
        feedbackAbrir: "Enviar sugerencia",
        feedbackAbrirCorto: "Opinión",
        feedbackTitle: "Sugerencias",
        feedbackHelp: "Cuéntanos un error o una idea. Se guarda en el servidor local.",
        feedbackTipo: "Tipo",
        feedbackTipoSugerencia: "Sugerencia",
        feedbackTipoError: "Error",
        feedbackTipoOtro: "Otro",
        feedbackNombre: "Nombre (opcional)",
        feedbackMensaje: "Mensaje",
        feedbackEnviar: "Enviar",
        feedbackCerrar: "Cerrar",
        feedbackCorto: "Escribe al menos 10 caracteres.",
        feedbackOk: "Gracias. Guardamos tu mensaje.",
        feedbackFail: "No se pudo enviar. ¿Está el backend en el puerto 8000?",
        menuHerramientas: "Herramientas",
        cuentaEntrar: "Entrar",
        cuentaSalir: "Salir",
        cuentaCrear: "Crear cuenta",
        cuentaTitulo: "Inicia sesión",
        cuentaTituloCrear: "Crear cuenta",
        cuentaAyudaCrear: "Elige un usuario y una contraseña para guardar tu rutina.",
        cuentaClave2: "Confirmar contraseña",
        cuentaClave2Ph: "Vuelve a ingresar tu contraseña",
        cuentaYaTengo: "Ya tengo cuenta",
        cuentaClavesDistintas: "Las contraseñas no coinciden.",
        cuentaCerrar: "Cerrar",
        cuentaAyuda: "Accede a tu rutina y guarda tu progreso.",
        cuentaUsuario: "Usuario",
        cuentaUsuarioPh: "Ingresa tu usuario",
        cuentaClave: "Contraseña",
        cuentaClavePh: "Ingresa tu contraseña",
        cuentaVerClave: "Mostrar contraseña",
        cuentaOcultarClave: "Ocultar contraseña",
        cuentaError: "Usuario o contraseña no coinciden.",
        cuentaOcupado: "Ese usuario ya existe.",
        cuentaInvalida: "El usuario lleva de 3 a 40 caracteres y la contraseña al menos 6.",
        cuentaFallo: "No se pudo entrar. ¿Está el backend en el puerto 8000?",
        cuentaParaAgregar: "Entra para agregar",
        planCrear: "Crear rutina",
        planTitulo: "Rutina",
        planAgregarDia: "Agregar día",
        planAgregarEjercicio: "Agregar ejercicio",
        planVolver: "Volver a la rutina",
        planQuitarDia: "Quitar día",
        planDiaN: "Día {n}",
        planNombre: "Nombre del día",
        planNombreRutina: "Nombre de la rutina",
        planDeshacer: "Deshacer",
        planRehacer: "Rehacer",
        planTexto: "Texto",
        planImagen: "Imagen",
        planEjercicioCorto: "Ejercicio",
        planHorizontal: "Horizontal",
        planVertical: "Vertical",
        planVistaImpresion: "Vista previa",
        planGuardar: "Guardar",
        planGuardado: "Guardado",
        planPdfCorto: "PDF",
        planPanel: "Panel",
        planPlantillas: "Plantillas",
        planMover: "Mover",
        planDuplicar: "Duplicar",
        planExportar: "Exportar PDF",
        planPlantilla: "Plantilla",
        planEsteDia: "Este día",
        planRiel: "Secciones del editor",
        planRielDias: "Días",
        planRielEjercicios: "Ejercicios",
        planRielPacientes: "Pacientes",
        planRielPlantillas: "Plantillas",
        planContraer: "Contraer menú",
        planSeleccionado: "Ejercicio seleccionado",
        planDocumento: "Documento",
        planGeneral: "General",
        planPestanaImagen: "Imagen",
        planDiseno: "Diseño",
        planEliminar: "Eliminar",
        planObjetivo: "Objetivo",
        planCambiarImagenes: "Cambiar imágenes",
        planTamano: "Tamaño",
        planDisenoFila: "En fila",
        planDisenoPila: "Apilado",
        planMostrar: "Mostrar",
        planPagina: "Página {n} de {total}",
        planPaginaAnterior: "Página anterior",
        planPaginaSiguiente: "Página siguiente",
        planMedidaH: "A4 (297 × 210 mm)",
        planMedidaV: "A4 (210 × 297 mm)",
        planPlantillasAyuda: "Aquí vas a elegir el diseño de la hoja. Todavía no hay plantillas.",
        planDuplicarDia: "Duplicar día",
        planSubirDia: "Subir día",
        planBajarDia: "Bajar día",
        planOcultarPanel: "Ocultar",
        planMas: "Más acciones",
        planVacio: "Elige un músculo y agrega ejercicios de este día.",
        planSinRutina: "Crea una rutina",
        planMusculos: "Músculos",
        planAgregar: "Agregar a {dia}",
        planYa: "En {dia}",
        planNota: "Nota",
        planObservaciones: "Observaciones",
        planSubir: "Subir",
        planBajar: "Bajar",
        planQuitar: "Quitar",
        planPdf: "Descargar rutina",
        planPdfDia: "Descargar este día",
        planTuImagen: "Tu imagen",
        planSubirImagen: "Subir imagen",
        planQuitarImagen: "Quitar imagen",
        planMusculosFigura: "Músculos trabajados",
        planFigura: "Figura",
        planMujer: "Mujer",
        planHombre: "Hombre",
        planFrente: "Frente",
        planEspalda: "Espalda",
        planImagenGrande: "Esa imagen es demasiado grande.",
        planImagenMala: "No se pudo leer esa imagen.",
        planLogo: "Logo de la empresa",
        planSubirLogo: "Subir logo",
        planPaciente: "Paciente",
        planPacientePh: "Nombre del paciente",
        planPacienteInfo: "Información",
        planPacienteInfoPh: "Edad, objetivo u otra nota",
        planEjercicioPropio: "Ejercicio propio",
        planNombreEjercicio: "Nombre del ejercicio",
        planSinMusculo: "Sin músculo",
        planVista: "Hoja",
        planVerHoja: "Ver la hoja",
        planEditarHoja: "Editar",
        planAmpliar: "Ampliar",
        planReducir: "Reducir",
        planSeries: "Series",
        planRepeticiones: "Repeticiones",
        planPeso: "Peso",
        planDescanso: "Descanso",
        planPresentacion: "Presentación",
        planAgregarDiapositiva: "Agregar diapositiva",
        planIncluirDia: "Incluir día",
        planIncluirEjercicio: "Incluir ejercicio",
        planDiapoTitulo: "Título",
        planDiapoTituloPh: "Título de la diapositiva",
        planDiapoTexto: "Texto",
        planDiapoTextoPh: "Escribe lo que quieras",
        planDiapoDia: "Día de la rutina",
        planDiapoEjercicio: "Ejercicio de la rutina",
        planDiapoVacio: "Agrega una diapositiva para armar la presentación.",
        planDiapoPerdida: "Ya no está en la rutina.",
    },
    EN: {
        placeholderBusq: "// SEARCH EXERCISE, ZONE OR EQUIPMENT...",
        biocineticaTitle: "BIOKINETICS",
        biocineticaPick: "Select your muscle group",
        biocineticaDesc: "Pick one group to filter the catalog. The map and the cards share the same filter.",
        muscleSeleccionado: "Selected",
        muscleCount: "{n} options · 1 selected",
        bodyFront: "Front",
        bodyBack: "Back",
        catalogoTitle: "EXERCISE CATALOG",
        safeGreenTitle: "SAFE-GREEN MODE",
        safeGreenDesc: "Real inclusion, not “easy mode”. The first filter is designed for people with reduced mobility in the lower body: it isolates 80 exercises whose prime movers are not the legs (suited to a wheelchair or pulleys), dropping false positives such as the seated calf raise. The second filter shows stretching only.\nNote: This tool classifies technical data and does not replace professional medical advice.",
        chkSentada: "No legs required (chair / seated pulley)",
        badgeSentado: "SEATED",
        badgeSinPiernas: "NO LEGS",
        chkImpacto: "Stretching only",
        lblZona: "ZONE",
        lblEquipo: "EQUIPMENT",
        equipTodos: "Select All",
        equipTodosCentro: "All equipment",
        equipReset: "Reset",
        lblNivel: "LEVEL",
        badgeBajoImpacto: "LOW IMPACT",
        sinResultados: "No exercises matched those filters.",
        cargando: "Loading catalog…",
        errorConexion: "API is offline. Start the backend and reload.",
        skipCatalog: "Skip to catalog",
        langGroup: "Language",
        lblBusqueda: "Search exercises",
        paginationNav: "Pagination",
        pageGo: "Go to page",
        pagePrev: "Previous page",
        pageNext: "Next page",
        abrirFicha: "Open detail",
        feedbackAbrir: "Send feedback",
        feedbackAbrirCorto: "Feedback",
        feedbackTitle: "Feedback",
        feedbackHelp: "Tell us about a bug or an idea. It is stored on the local server.",
        feedbackTipo: "Type",
        feedbackTipoSugerencia: "Suggestion",
        feedbackTipoError: "Bug",
        feedbackTipoOtro: "Other",
        feedbackNombre: "Name (optional)",
        feedbackMensaje: "Message",
        feedbackEnviar: "Send",
        feedbackCerrar: "Close",
        feedbackCorto: "Please write at least 10 characters.",
        feedbackOk: "Thanks. Your message was saved.",
        feedbackFail: "Could not send. Is the backend running on port 8000?",
        menuHerramientas: "Tools",
        cuentaEntrar: "Sign in",
        cuentaSalir: "Sign out",
        cuentaCrear: "Create account",
        cuentaTitulo: "Sign in",
        cuentaTituloCrear: "Create account",
        cuentaAyudaCrear: "Choose a username and a password to save your routine.",
        cuentaClave2: "Confirm password",
        cuentaClave2Ph: "Enter your password again",
        cuentaYaTengo: "I already have an account",
        cuentaClavesDistintas: "The passwords do not match.",
        cuentaCerrar: "Close",
        cuentaAyuda: "Open your routine and save your progress.",
        cuentaUsuario: "Username",
        cuentaUsuarioPh: "Enter your username",
        cuentaClave: "Password",
        cuentaClavePh: "Enter your password",
        cuentaVerClave: "Show password",
        cuentaOcultarClave: "Hide password",
        cuentaError: "Username or password does not match.",
        cuentaOcupado: "That username already exists.",
        cuentaInvalida: "Use 3 to 40 characters for the username and at least 6 for the password.",
        cuentaFallo: "Could not sign in. Is the backend running on port 8000?",
        cuentaParaAgregar: "Sign in to add",
        planCrear: "Create routine",
        planTitulo: "Routine",
        planAgregarDia: "Add day",
        planAgregarEjercicio: "Add exercise",
        planVolver: "Back to the routine",
        planQuitarDia: "Remove day",
        planDiaN: "Day {n}",
        planNombre: "Day name",
        planNombreRutina: "Routine name",
        planDeshacer: "Undo",
        planRehacer: "Redo",
        planTexto: "Text",
        planImagen: "Image",
        planEjercicioCorto: "Exercise",
        planHorizontal: "Landscape",
        planVertical: "Portrait",
        planVistaImpresion: "Print preview",
        planGuardar: "Save",
        planGuardado: "Saved",
        planPdfCorto: "PDF",
        planPanel: "Panel",
        planPlantillas: "Templates",
        planMover: "Move",
        planDuplicar: "Duplicate",
        planExportar: "Export PDF",
        planPlantilla: "Template",
        planEsteDia: "This day",
        planRiel: "Editor sections",
        planRielDias: "Days",
        planRielEjercicios: "Exercises",
        planRielPacientes: "Patients",
        planRielPlantillas: "Templates",
        planContraer: "Collapse menu",
        planSeleccionado: "Selected exercise",
        planDocumento: "Document",
        planGeneral: "General",
        planPestanaImagen: "Image",
        planDiseno: "Design",
        planEliminar: "Delete",
        planObjetivo: "Goal",
        planCambiarImagenes: "Change images",
        planTamano: "Size",
        planDisenoFila: "Side by side",
        planDisenoPila: "Stacked",
        planMostrar: "Show",
        planPagina: "Page {n} of {total}",
        planPaginaAnterior: "Previous page",
        planPaginaSiguiente: "Next page",
        planMedidaH: "A4 (297 × 210 mm)",
        planMedidaV: "A4 (210 × 297 mm)",
        planPlantillasAyuda: "Sheet designs will be chosen here. There are no templates yet.",
        planDuplicarDia: "Duplicate day",
        planSubirDia: "Move day up",
        planBajarDia: "Move day down",
        planOcultarPanel: "Hide",
        planMas: "More actions",
        planVacio: "Pick a muscle and add exercises for this day.",
        planSinRutina: "Create a routine",
        planMusculos: "Muscles",
        planAgregar: "Add to {dia}",
        planYa: "On {dia}",
        planNota: "Note",
        planObservaciones: "Notes",
        planSubir: "Move up",
        planBajar: "Move down",
        planQuitar: "Remove",
        planPdf: "Download routine",
        planPdfDia: "Download this day",
        planTuImagen: "Your image",
        planSubirImagen: "Upload image",
        planQuitarImagen: "Remove image",
        planMusculosFigura: "Muscles worked",
        planFigura: "Figure",
        planMujer: "Woman",
        planHombre: "Man",
        planFrente: "Front",
        planEspalda: "Back",
        planImagenGrande: "That image is too large.",
        planImagenMala: "That image could not be read.",
        planLogo: "Company logo",
        planSubirLogo: "Upload logo",
        planPaciente: "Patient",
        planPacientePh: "Patient name",
        planPacienteInfo: "Information",
        planPacienteInfoPh: "Age, goal or another note",
        planEjercicioPropio: "Custom exercise",
        planNombreEjercicio: "Exercise name",
        planSinMusculo: "No muscle",
        planVista: "Sheet",
        planVerHoja: "View the sheet",
        planEditarHoja: "Edit",
        planAmpliar: "Enlarge",
        planReducir: "Reduce",
        planSeries: "Sets",
        planRepeticiones: "Reps",
        planPeso: "Weight",
        planDescanso: "Rest",
        planPresentacion: "Presentation",
        planAgregarDiapositiva: "Add slide",
        planIncluirDia: "Include day",
        planIncluirEjercicio: "Include exercise",
        planDiapoTitulo: "Title",
        planDiapoTituloPh: "Slide title",
        planDiapoTexto: "Text",
        planDiapoTextoPh: "Write anything you want",
        planDiapoDia: "Routine day",
        planDiapoEjercicio: "Routine exercise",
        planDiapoVacio: "Add a slide to build the presentation.",
        planDiapoPerdida: "No longer in the routine.",
    },
};

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancarHUD);
} else {
    arrancarHUD();
}

function arrancarHUD() {
    inicializarHUD();
    cargarEjercicios(1).then(() => restaurarFichaDesdeHash());
}

function inicializarHUD() {
    pintarZonas();
    pintarEquipos();
    pintarNiveles();
    inicializarMapaCorporal();

    const searchInput = document.getElementById("hud-search-input");
    let timeoutId;
    searchInput.addEventListener("input", (e) => {
        clearTimeout(timeoutId);
        terminoBusqueda = e.target.value.trim();
        timeoutId = setTimeout(() => cargarEjercicios(1), 300);
    });

    document.getElementById("toggle-seated").addEventListener("change", () => cargarEjercicios(1));
    document.getElementById("toggle-impact").addEventListener("change", () => cargarEjercicios(1));
    document.getElementById("equip-select-all").addEventListener("click", () => seleccionarEquipo(""));
    document.getElementById("equip-reset").addEventListener("click", () => seleccionarEquipo(""));
    document.getElementById("equip-todos").addEventListener("click", () => seleccionarEquipo(""));
    document.getElementById("muscle-select-all").addEventListener("click", () => seleccionarZona(""));
    document.getElementById("muscle-reset").addEventListener("click", () => seleccionarZona(""));
    document.getElementById("btn-es").addEventListener("click", () => cambiarIdioma("ES"));
    document.getElementById("btn-en").addEventListener("click", () => cambiarIdioma("EN"));
    inicializarFeedback();
    inicializarPlan();
    inicializarCuenta();

    document.getElementById("btn-es").classList.toggle("is-active", idiomaActual === "ES");
    document.getElementById("btn-en").classList.toggle("is-active", idiomaActual === "EN");
    document.getElementById("btn-es").setAttribute("aria-pressed", String(idiomaActual === "ES"));
    document.getElementById("btn-en").setAttribute("aria-pressed", String(idiomaActual === "EN"));
    actualizarTextosInterfaz();
}

function inicializarFeedback() {
    const dialogo = document.getElementById("feedback-dialog");
    const form = document.getElementById("feedback-form");
    const abrir = document.getElementById("btn-feedback");
    const cancelar = document.getElementById("feedback-cancel");
    const estado = document.getElementById("feedback-status");

    abrir.addEventListener("click", () => {
        estado.hidden = true;
        estado.textContent = "";
        dialogo.showModal();
        document.getElementById("feedback-mensaje").focus();
    });

    cancelar.addEventListener("click", () => dialogo.close());

    dialogo.addEventListener("click", (evento) => {
        if (evento.target === dialogo) dialogo.close();
    });

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const t = traduccionesUI[idiomaActual];
        const mensaje = document.getElementById("feedback-mensaje").value.trim();
        if (mensaje.length < 10) {
            estado.hidden = false;
            estado.classList.add("is-error");
            estado.textContent = t.feedbackCorto;
            return;
        }

        try {
            const respuesta = await fetch(FEEDBACK_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nombre: document.getElementById("feedback-nombre").value.trim(),
                    tipo: document.getElementById("feedback-tipo").value,
                    mensaje,
                }),
            });
            if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
            estado.hidden = false;
            estado.classList.remove("is-error");
            estado.textContent = t.feedbackOk;
            form.reset();
            setTimeout(() => dialogo.close(), 900);
        } catch (error) {
            console.error(error);
            estado.hidden = false;
            estado.classList.add("is-error");
            estado.textContent = t.feedbackFail;
        }
    });
}

function inicializarMapaCorporal() {
    const board = document.getElementById("body-board");
    if (!board || board.dataset.ready) return;
    board.dataset.ready = "true";

    board.addEventListener("click", (evento) => {
        const parte = evento.target.closest("[data-muscle]");
        if (!parte) return;
        seleccionarZona(parte.getAttribute("data-muscle"));
    });

    board.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter" && evento.key !== " ") return;
        const parte = evento.target.closest("[data-muscle]");
        if (!parte) return;
        evento.preventDefault();
        seleccionarZona(parte.getAttribute("data-muscle"));
    });
}

function seleccionarZona(id) {
    zonaActiva = id;
    pintarZonas();
    cargarEjercicios(1);
}

function seleccionarEquipo(id) {
    equipoActivo = id;
    pintarEquipos();
    cargarEjercicios(1);
}

function seleccionarNivel(id) {
    nivelActivo = id;
    pintarNiveles();
    cargarEjercicios(1);
}

function pintarChips(contenedorId, opciones, valorActivo, alElegir) {
    const caja = document.getElementById(contenedorId);
    if (!caja) return;
    caja.replaceChildren();
    opciones.forEach((opcion) => {
        const btn = document.createElement("button");
        btn.type = "button";
        const activa = opcion.id === valorActivo;
        btn.className = "muscle-btn" + (activa ? " is-active" : "");
        btn.textContent = idiomaActual === "ES" ? opcion.es : opcion.en;
        btn.setAttribute("aria-pressed", String(activa));
        btn.addEventListener("click", () => alElegir(opcion.id));
        caja.appendChild(btn);
    });
}

function nombreEquipo(opcion) {
    return idiomaActual === "ES" ? opcion.es : opcion.en;
}

function trazoIcono(nombre) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const trazos = {
        dumbbell: "M4 10h2v4H4zM18 10h2v4h-2zM6 12h12",
        barbell: "M3 9v6M6 8v8M18 8v8M21 9v6M6 12h12",
        kettle: "M8 8h8l1 3v6a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3v-6l1-3zM10 8V6h4v2",
        bands: "M5 7c4 0 4 10 10 10M5 17c4 0 4-10 10-10",
        cable: "M12 3v18M7 8h10M7 16h10",
        machine: "M5 4h14v16H5zM9 8v8M15 8v8",
        body: "M12 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 9h8l-1 12H9L8 9z",
        ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16",
        foam: "M4 10h16v4H4zM6 10v4M18 10v4",
        other: "M5 12h14M12 5v14",
        none: "M5 5l14 14M19 5L5 19",
    };
    const d = trazos[nombre] || trazos.other;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
}

function pintarEquipos() {
    const aro = document.getElementById("equip-map");
    const iconos = document.getElementById("equip-icons");
    const actual = document.getElementById("equip-current");
    if (!aro || !iconos || !actual) return;

    const elegido = EQUIPOS.find((eq) => eq.id === equipoActivo) || EQUIPOS[0];
    actual.textContent = nombreEquipo(elegido);

    const delAro = EQUIPOS.filter((eq) => eq.rim);
    aro.replaceChildren();
    delAro.forEach((opcion, indice) => {
        const angulo = (360 / delAro.length) * indice;
        const activa = opcion.id === equipoActivo;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "equip-dial__label" + (activa ? " is-active" : "");
        btn.textContent = nombreEquipo(opcion);
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", String(activa));
        btn.setAttribute("aria-label", nombreEquipo(opcion));
        btn.style.setProperty("--a", `${angulo}deg`);
        btn.addEventListener("click", () => seleccionarEquipo(opcion.id));
        aro.appendChild(btn);
    });

    iconos.replaceChildren();
    EQUIPOS.filter((eq) => eq.id).forEach((opcion) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "equip-icon" + (opcion.id === equipoActivo ? " is-active" : "");
        const etiqueta = nombreEquipo(opcion);
        btn.setAttribute("aria-pressed", String(opcion.id === equipoActivo));
        btn.setAttribute("aria-label", etiqueta);
        btn.setAttribute("data-nombre", etiqueta);
        btn.appendChild(trazoIcono(opcion.icon));
        btn.addEventListener("click", () => seleccionarEquipo(opcion.id));
        iconos.appendChild(btn);
    });
}

function pintarNiveles() {
    pintarChips("nivel-map", NIVELES, nivelActivo, seleccionarNivel);
}

function iconoMusculo(nombre) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("class", "muscle-card__svg");
    svg.setAttribute("aria-hidden", "true");
    const trazos = {
        todas: '<circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="5"/><path d="M24 6v7M24 35v7M6 24h7M35 24h7"/>',
        abs: '<circle cx="24" cy="8" r="3.2"/><path d="M16 18h16l-2 16H18z"/><path d="M20 22h8M20 27h8M20 32h8"/>',
        chest: '<path d="M10 22c4-8 24-8 28 0v6c-5 6-23 6-28 0z"/><path d="M24 16v14"/>',
        shoulders: '<path d="M12 28c0-8 5-14 12-14s12 6 12 14"/><path d="M8 26c2-6 6-9 10-9M40 26c-2-6-6-9-10-9"/>',
        biceps: '<path d="M10 30c0-6 4-10 9-10 3 0 4 3 8 3 5 0 9 4 9 9v4H18"/><path d="M19 20c0-5 3-9 7-9"/>',
        triceps: '<path d="M38 30c0-6-4-10-9-10-3 0-4 3-8 3-5 0-9 4-9 9v4h18"/><path d="M29 20c0-5-3-9-7-9"/>',
        lats: '<path d="M24 12v22"/><path d="M24 16c-8 4-12 12-12 20M24 16c8 4 12 12 12 20"/><path d="M16 38h16"/>',
        midback: '<path d="M24 10v26"/><path d="M16 16c4 2 8 2 8 8s-4 6-8 8M32 16c-4 2-8 2-8 8s4 6 8 8"/>',
        lumbar: '<path d="M24 8v32"/><path d="M18 14h12M18 20h12"/><path d="M16 28c8 6 16 6 16 0"/>',
        traps: '<path d="M10 28l14-16 14 16"/><path d="M16 28h16"/><path d="M24 12v20"/>',
        quads: '<path d="M16 8h6l2 22-4 12M32 8h-6l-2 22 4 12"/><path d="M18 20h4M26 20h4"/>',
        hams: '<path d="M16 10h6v20l-3 12M32 10h-6v20l3 12"/>',
        glutes: '<path d="M14 18c0-6 4-10 10-10s10 4 10 10c0 8-4 14-10 14s-10-6-10-14z"/><path d="M24 12v20"/>',
        calves: '<path d="M18 8l2 18-4 16M30 8l-2 18 4 16"/><path d="M16 26h6M26 26h6"/>',
        abductors: '<path d="M18 10v28M30 10v28"/><path d="M18 22H8l4-4M18 22H8l4 4M30 22h10l-4-4M30 22h10l-4 4"/>',
        adductors: '<path d="M12 10v28M36 10v28"/><path d="M18 22h12M22 18l-4 4 4 4M26 18l4 4-4 4"/>',
        forearms: '<path d="M14 12h8v10l-3 18M34 12h-8v10l3 18"/>',
        neck: '<circle cx="24" cy="10" r="5"/><path d="M18 16h12l-1 10H19z"/><path d="M16 30h16"/>',
    };
    svg.innerHTML = trazos[nombre] || trazos.todas;
    return svg;
}

function pintarZonas() {
    const mapa = document.getElementById("muscle-map");
    const t = traduccionesUI[idiomaActual];
    mapa.replaceChildren();

    ZONAS.forEach((zona) => {
        const btn = document.createElement("button");
        btn.type = "button";
        const activa = zona.id === zonaActiva;
        const nombre = idiomaActual === "ES" ? zona.es : zona.en;
        btn.className = "muscle-card" + (activa ? " is-active" : "");
        btn.setAttribute("aria-pressed", String(activa));
        btn.setAttribute("aria-label", activa ? `${nombre}. ${t.muscleSeleccionado}` : nombre);
        btn.appendChild(iconoMusculo(zona.icon));
        const etiqueta = document.createElement("span");
        etiqueta.className = "muscle-card__label";
        etiqueta.textContent = nombre;
        btn.appendChild(etiqueta);
        const badge = document.createElement("span");
        badge.className = "muscle-card__badge";
        badge.textContent = `✓ ${t.muscleSeleccionado}`;
        btn.appendChild(badge);
        btn.addEventListener("click", () => seleccionarZona(zona.id));
        mapa.appendChild(btn);
    });

    const cuenta = document.getElementById("muscle-count");
    if (cuenta) cuenta.textContent = t.muscleCount.replace("{n}", String(ZONAS.length));

    document.querySelectorAll("[data-muscle]").forEach((el) => {
        const id = el.getAttribute("data-muscle");
        const zona = ZONAS.find((z) => z.id === id);
        const nombre = zona ? (idiomaActual === "ES" ? zona.es : zona.en) : id;
        const activa = id === zonaActiva && zonaActiva !== "";
        const enPlan = musculosDelPlan().has(id);
        el.classList.toggle("is-active", activa);
        el.classList.toggle("en-plan", enPlan);
        el.setAttribute("aria-pressed", String(activa));
        el.setAttribute("aria-label", nombre);
        let title = el.querySelector("title");
        if (!title) {
            title = document.createElementNS("http://www.w3.org/2000/svg", "title");
            el.insertBefore(title, el.firstChild);
        }
        title.textContent = nombre;
    });
}

async function cargarEjercicios(pagina = 1) {
    paginaActual = pagina;
    const t = traduccionesUI[idiomaActual];
    mostrarEstado(t.cargando, false);
    if (eligiendo) {
        const estado = document.getElementById("plan-elegir-estado");
        const lista = document.getElementById("plan-elegir-lista");
        if (estado) {
            estado.hidden = false;
            estado.textContent = t.cargando;
        }
        if (lista) lista.replaceChildren();
    }

    const params = new URLSearchParams({
        page: String(pagina),
        limit: "20",
    });
    if (terminoBusqueda) params.set("search", terminoBusqueda);
    if (zonaActiva) params.set("muscle_id", zonaActiva);
    if (equipoActivo) params.set("equipment", equipoActivo);
    if (nivelActivo) params.set("level", nivelActivo);
    if (document.getElementById("toggle-seated").checked) params.set("no_legs", "true");
    if (document.getElementById("toggle-impact").checked) params.set("low_impact", "true");

    if (catalogoAbort) catalogoAbort.abort();
    catalogoAbort = new AbortController();
    const { signal } = catalogoAbort;

    try {
        const respuesta = await fetch(`${API_URL}?${params.toString()}`, { signal });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const resultado = await respuesta.json();
        mostrarEstado("", false);
        totalPaginasCatalogo = resultado.total_paginas || 1;
        listaEjerciciosActuales = resultado.data || [];
        if (ejercicioSeleccionado) {
            const clave = idEjercicio(ejercicioSeleccionado);
            const enPagina = listaEjerciciosActuales.find((ej) => mismaFicha(ej, ejercicioSeleccionado));
            ejercicioSeleccionado = enPagina || (clave != null ? ejercicioSeleccionado : null);
        }
        renderizarEjercicios(listaEjerciciosActuales);
        renderizarPaginacion(resultado.pagina_actual || 1, totalPaginasCatalogo);
        pintarListaElegir(false);
    } catch (error) {
        if (error.name === "AbortError") return;
        console.error(error);
        listaEjerciciosActuales = [];
        totalPaginasCatalogo = 1;
        document.getElementById("exercise-feed").replaceChildren();
        document.getElementById("hud-pagination").replaceChildren();
        mostrarEstado(t.errorConexion, true);
        pintarListaElegir(true);
    }
}

function mostrarEstado(texto, esError) {
    const status = document.getElementById("hud-status");
    if (!texto) {
        status.hidden = true;
        status.textContent = "";
        return;
    }
    status.hidden = false;
    status.textContent = texto;
    status.classList.toggle("is-error", esError);
}

function cambiarIdioma(nuevoIdioma) {
    idiomaActual = nuevoIdioma;
    guardarIdioma(nuevoIdioma);
    const btnEs = document.getElementById("btn-es");
    const btnEn = document.getElementById("btn-en");
    btnEs.classList.toggle("is-active", nuevoIdioma === "ES");
    btnEn.classList.toggle("is-active", nuevoIdioma === "EN");
    btnEs.setAttribute("aria-pressed", String(nuevoIdioma === "ES"));
    btnEn.setAttribute("aria-pressed", String(nuevoIdioma === "EN"));
    actualizarTextosInterfaz();
    pintarZonas();
    pintarEquipos();
    pintarNiveles();
    renderizarEjercicios(listaEjerciciosActuales);
}

function actualizarTextosInterfaz() {
    const t = traduccionesUI[idiomaActual];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const clave = el.getAttribute("data-i18n");
        if (t[clave]) el.textContent = t[clave];
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        const clave = el.getAttribute("data-i18n-aria");
        if (t[clave]) el.setAttribute("aria-label", t[clave]);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const clave = el.getAttribute("data-i18n-placeholder");
        if (t[clave]) el.placeholder = t[clave];
    });
    document.querySelectorAll(".cuenta-ver[aria-pressed='true']").forEach((boton) => {
        boton.setAttribute("aria-label", t.cuentaOcultarClave);
    });
    document.getElementById("hud-search-input").placeholder = t.placeholderBusq;
    document.documentElement.lang = idiomaActual === "ES" ? "es" : "en";
    pintarPlan();
}

function renderizarEjercicios(lista) {
    const contenedor = document.getElementById("exercise-feed");
    const t = traduccionesUI[idiomaActual];
    contenedor.replaceChildren();

    if (lista.length === 0) {
        mostrarEstado(t.sinResultados, false);
        return;
    }

    lista.forEach((ej) => {
        const titulo = pick(ej, "TITLE");
        const zona = pick(ej, "BODYPART") || "N/A";
        const equipo = pick(ej, "EQUIPMENT") || "N/A";
        const nivel = pick(ej, "LEVEL") || "N/A";
        const descripcion = pick(ej, "DESC") || (idiomaActual === "ES"
            ? "Sin descripción disponible."
            : "No description available.");

        const tarjeta = document.createElement("button");
        tarjeta.type = "button";
        tarjeta.className = "exercise-card";
        const seleccionada = mismaFicha(ejercicioSeleccionado, ej);
        if (seleccionada) tarjeta.classList.add("is-selected");
        tarjeta.setAttribute("aria-pressed", String(seleccionada));
        tarjeta.setAttribute("aria-label", `${t.abrirFicha}: ${titulo || "Ejercicio"}`);
        const idFicha = idEjercicio(ej);
        if (idFicha != null) tarjeta.dataset.exerciseId = String(idFicha);

        const h = document.createElement("span");
        h.className = "card-title";
        h.textContent = titulo || "Ejercicio";

        const meta = document.createElement("div");
        meta.className = "card-meta";
        meta.append(
            badge(`${t.lblZona}: ${zona}`, "card-badge--zone"),
            badge(`${t.lblEquipo}: ${equipo}`, "card-badge--equip"),
            badge(`${t.lblNivel}: ${nivel}`, "card-badge--level"),
        );
        if (ej.NO_LEGS) {
            meta.append(badge(t.badgeSinPiernas, "card-badge--safe"));
        } else if (ej.IS_SITTING || ej.SENTADO_SITTING) {
            meta.append(badge(t.badgeSentado, "card-badge--safe"));
        }
        if (ej.LOW_IMPACT) {
            meta.append(badge(t.badgeBajoImpacto, "card-badge--safe"));
        }

        const p = document.createElement("p");
        p.className = "card-desc";
        p.textContent = descripcion;

        tarjeta.append(h, meta, p);
        tarjeta.addEventListener("click", () => {
            ejercicioSeleccionado = ej;
            const id = idEjercicio(ej);
            escribirHashFicha(id);
            if (id != null) {
                window.location.href = `/visor.html?ejercicio=${id}`;
                return;
            }
            renderizarEjercicios(listaEjerciciosActuales);
        });

        const item = document.createElement("div");
        item.className = "exercise-item";
        item.append(tarjeta);
        contenedor.appendChild(item);
    });
}

function idEjercicio(ej) {
    if (!ej) return null;
    const numero = Number(ej.id);
    return Number.isInteger(numero) ? numero : null;
}

function mismaFicha(a, b) {
    const idA = idEjercicio(a);
    const idB = idEjercicio(b);
    return idA != null && idA === idB;
}

function escribirHashFicha(id) {
    if (id == null) return;
    const siguiente = `${HASH_FICHA}${id}`;
    if (window.location.hash !== siguiente) {
        history.replaceState(null, "", siguiente);
    }
}

function leerHashFicha() {
    const hash = window.location.hash || "";
    if (!hash.startsWith(HASH_FICHA)) return null;
    const numero = Number(hash.slice(HASH_FICHA.length));
    return Number.isInteger(numero) ? numero : null;
}

async function restaurarFichaDesdeHash() {
    const id = leerHashFicha();
    if (id == null) return;
    const enPagina = listaEjerciciosActuales.find((ej) => idEjercicio(ej) === id);
    if (enPagina) {
        ejercicioSeleccionado = enPagina;
        renderizarEjercicios(listaEjerciciosActuales);
    }
}

function pick(ej, campo) {
    const primario = idiomaActual === "ES" ? `${campo}_ES` : `${campo}_EN`;
    const respaldo = idiomaActual === "ES" ? `${campo}_EN` : `${campo}_ES`;
    return ej[primario] || ej[respaldo] || "";
}

function badge(texto, extraClass) {
    const span = document.createElement("span");
    span.className = `card-badge ${extraClass}`;
    span.textContent = texto;
    return span;
}

function renderizarPaginacion(pagina, totalPaginas) {
    const box = document.getElementById("hud-pagination");
    box.replaceChildren();
    if (totalPaginas <= 1) return;

    const inicio = Math.max(1, pagina - 2);
    const fin = Math.min(totalPaginas, pagina + 2);

    if (pagina > 1) box.appendChild(crearBotonPagina("«", pagina - 1));
    if (inicio > 1) {
        box.appendChild(crearBotonPagina("1", 1));
        if (inicio > 2) box.appendChild(spanPuntos());
    }
    for (let i = inicio; i <= fin; i += 1) {
        box.appendChild(crearBotonPagina(String(i), i, i === pagina));
    }
    if (fin < totalPaginas) {
        if (fin < totalPaginas - 1) box.appendChild(spanPuntos());
        box.appendChild(crearBotonPagina(String(totalPaginas), totalPaginas));
    }
    if (pagina < totalPaginas) box.appendChild(crearBotonPagina("»", pagina + 1));
}

function crearBotonPagina(texto, numeroPagina, esActivo = false) {
    const t = traduccionesUI[idiomaActual];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "page-btn" + (esActivo ? " is-active" : "");
    btn.textContent = texto;
    if (texto === "«") btn.setAttribute("aria-label", t.pagePrev);
    else if (texto === "»") btn.setAttribute("aria-label", t.pageNext);
    else btn.setAttribute("aria-label", `${t.pageGo} ${numeroPagina}`);
    if (esActivo) btn.setAttribute("aria-current", "page");
    btn.addEventListener("click", () => cargarEjercicios(numeroPagina));
    return btn;
}

function spanPuntos() {
    const span = document.createElement("span");
    span.className = "page-ellipsis";
    span.textContent = "...";
    return span;
}
