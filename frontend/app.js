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

function planVacio() {
    return { abierta: false, diaActivo: 0, dias: [] };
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
    };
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
    guardarPlanLocal();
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
    dia.ejercicios.push({
        id,
        nota: "",
        tituloEs: ej.TITLE_ES || "",
        tituloEn: ej.TITLE_EN || "",
        muscleId: ej.MUSCLE_ID || "",
    });
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function quitarDelPlan(indice) {
    const dia = diaActivo();
    if (!dia) return;
    dia.ejercicios.splice(indice, 1);
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function moverEnPlan(indice, delta) {
    const dia = diaActivo();
    if (!dia) return;
    const destino = indice + delta;
    if (destino < 0 || destino >= dia.ejercicios.length) return;
    const [item] = dia.ejercicios.splice(indice, 1);
    dia.ejercicios.splice(destino, 0, item);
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
    panel.showModal();
    const nombre = document.getElementById("plan-nombre");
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
    if (rutina) rutina.hidden = eligiendo;
    if (elegir) elegir.hidden = !eligiendo;
    if (eligiendo) pintarListaElegir(false);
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
    plan.dias.push({ nombre: "", ejercicios: [] });
    plan.diaActivo = plan.dias.length - 1;
    plan.abierta = true;
    guardarPlan();
    pintarPlan();
    renderizarEjercicios(listaEjerciciosActuales);
}

function quitarDia(indice) {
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
        cerrarPlan();
        marcarMusculosDelPlan();
        return;
    }

    const etiqueta = document.createElement("label");
    etiqueta.className = "plan-etiqueta";
    etiqueta.htmlFor = "plan-nombre";
    etiqueta.textContent = t.planNombre;

    const nombre = document.createElement("input");
    nombre.id = "plan-nombre";
    nombre.className = "plan-input";
    nombre.type = "text";
    nombre.maxLength = 40;
    nombre.autocomplete = "off";
    nombre.placeholder = t.planDiaN.replace("{n}", String(plan.diaActivo + 1));
    nombre.value = dia.nombre;
    nombre.addEventListener("input", () => {
        dia.nombre = nombre.value.slice(0, 40);
        guardarPlan();
        refrescarNombreDia();
    });

    const quitar = botonPlan(t.planQuitarDia, false, () => quitarDia(plan.diaActivo));
    quitar.classList.add("plan-quitar-dia");

    const sumar = document.createElement("button");
    sumar.type = "button";
    sumar.className = "plan-sumar";
    sumar.textContent = t.planAgregarEjercicio;
    sumar.addEventListener("click", abrirElegir);

    const musculos = document.createElement("p");
    musculos.className = "plan-musculos";
    const nombres = nombresMusculosDelPlan();
    musculos.hidden = nombres.length === 0;
    musculos.textContent = nombres.length ? `${t.planMusculos}: ${nombres.join(", ")}` : "";

    const lista = document.createElement("ol");
    lista.className = "plan-lista";
    dia.ejercicios.forEach((item, indice) => {
        const fila = document.createElement("li");
        fila.className = "plan-fila";

        const titulo = document.createElement("p");
        titulo.className = "plan-fila__titulo";
        titulo.textContent = tituloGuardado(item);

        const nota = document.createElement("input");
        nota.className = "plan-nota";
        nota.type = "text";
        nota.maxLength = 200;
        nota.value = item.nota;
        nota.setAttribute("aria-label", `${t.planNota}: ${tituloGuardado(item)}`);
        nota.placeholder = t.planNota;
        nota.addEventListener("input", () => {
            dia.ejercicios[indice].nota = nota.value.slice(0, 200);
            guardarPlan();
        });

        const acciones = document.createElement("div");
        acciones.className = "plan-acciones";
        acciones.append(
            botonPlan(t.planSubir, indice === 0, () => moverEnPlan(indice, -1)),
            botonPlan(t.planBajar, indice === dia.ejercicios.length - 1, () => moverEnPlan(indice, 1)),
            botonPlan(t.planQuitar, false, () => quitarDelPlan(indice)),
        );

        fila.append(titulo, nota, acciones);
        lista.append(fila);
    });

    editor.append(etiqueta, nombre, sumar, quitar, musculos, lista);
    marcarMusculosDelPlan();
    sincronizarVistaPlan();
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

function inicializarPlan() {
    const crear = document.getElementById("menu-crear-rutina");
    const otroDia = document.getElementById("plan-agregar-dia");
    if (!crear || crear.dataset.ready) return;
    crear.dataset.ready = "true";
    crear.addEventListener("click", crearRutina);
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
        planVacio: "Elige un músculo y agrega ejercicios de este día.",
        planSinRutina: "Crea una rutina",
        planMusculos: "Músculos",
        planAgregar: "Agregar a {dia}",
        planYa: "En {dia}",
        planNota: "Nota",
        planSubir: "Subir",
        planBajar: "Bajar",
        planQuitar: "Quitar",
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
        planVacio: "Pick a muscle and add exercises for this day.",
        planSinRutina: "Create a routine",
        planMusculos: "Muscles",
        planAgregar: "Add to {dia}",
        planYa: "On {dia}",
        planNota: "Note",
        planSubir: "Move up",
        planBajar: "Move down",
        planQuitar: "Remove",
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
