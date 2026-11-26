// src/features/cm/presentation/components/GraficaTiemposPauteoUI.jsx
import { useMemo, useState } from 'react';

/**
 * Calcula los 5 días hábiles de pauteo tomando como base el día 28 de un mes/año dado.
 * Si el día 28 cae sábado o domingo, el primer día hábil pasa al lunes siguiente.
 * Se excluyen sábados (6) y domingos (0).
 */
export function obtenerVentana5DiasHabiles(anio, mes) {
  let fechaActual = new Date(anio, mes, 28, 0, 0, 0, 0);
  const diasHabiles = [];

  while (diasHabiles.length < 5) {
    const dayOfWeek = fechaActual.getDay(); // 0 = Domingo, 6 = Sábado
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      diasHabiles.push(new Date(fechaActual));
    }
    // Avanzar un día
    fechaActual = new Date(fechaActual.getFullYear(), fechaActual.getMonth(), fechaActual.getDate() + 1, 0, 0, 0, 0);
  }

  const inicio = diasHabiles[0];
  const fin = new Date(diasHabiles[4]);
  fin.setHours(23, 59, 59, 999);

  return {
    inicio,
    fin,
    diasHabiles,
    textoRango: `${String(inicio.getDate()).padStart(2, '0')}/${String(inicio.getMonth() + 1).padStart(2, '0')} al ${String(fin.getDate()).padStart(2, '0')}/${String(fin.getMonth() + 1).padStart(2, '0')}`
  };
}

/**
 * Determina si una fecha (string ISO o Date) está dentro de la ventana "A tiempo".
 * Regla general: Se toman 5 días HÁBILES de base considerando como inicio el día 28 de cada mes.
 * No se pautea sábados ni domingos, por lo que quedan excluidos del conteo de los 5 días.
 * Todo lo que ingrese posterior al 5to día hábil se clasifica como "A destiempo".
 */
export function clasificarPautaPorFecha(fechaStr) {
  if (!fechaStr) {
    return {
      estado: 'sin_fecha',
      etiqueta: 'Sin Fecha',
      color: 'var(--color-outline)',
      esATiempo: false
    };
  }

  const f = new Date(fechaStr);
  if (isNaN(f.getTime())) {
    return {
      estado: 'sin_fecha',
      etiqueta: 'Fecha Inválida',
      color: 'var(--color-outline)',
      esATiempo: false
    };
  }

  const dia = f.getDate();
  const mes = f.getMonth(); // 0 a 11 (9 = octubre, 10 = noviembre)
  const anio = f.getFullYear();

  // Excepción específica para el ciclo de Noviembre:
  // Comprende desde el 28 de Octubre (mes 9) hasta el 4 de Noviembre (mes 10) inclusive.
  const esPeriodoNoviembre =
    (mes === 9 && dia >= 20) ||
    (mes === 10 && dia <= 30);

  if (esPeriodoNoviembre) {
    const esCicloNoviembre =
      (mes === 9 && dia >= 28) ||
      (mes === 10 && dia <= 4);

    if (esCicloNoviembre) {
      return {
        estado: 'en_tiempo',
        etiqueta: 'A Tiempo (28/10 al 04/11)',
        color: '#10b981', // Emerald
        esATiempo: true,
        fechaObj: f
      };
    }

    return {
      estado: 'destiempo',
      etiqueta: 'A Destiempo (Fin plazo: 04/11)',
      color: '#f59e0b', // Amber / Warning
      esATiempo: false,
      fechaObj: f
    };
  }

  // Regla general para el resto de meses: 5 días hábiles a partir del 28 (excluyendo sábados y domingos)
  let mesCiclo = mes;
  let anioCiclo = anio;
  if (dia < 20) {
    mesCiclo = mes === 0 ? 11 : mes - 1;
    anioCiclo = mes === 0 ? anio - 1 : anio;
  }

  const ventana = obtenerVentana5DiasHabiles(anioCiclo, mesCiclo);
  const estaEnTiempo = f >= ventana.inicio && f <= ventana.fin;

  if (estaEnTiempo) {
    return {
      estado: 'en_tiempo',
      etiqueta: `A Tiempo (${ventana.textoRango})`,
      color: '#10b981', // Emerald
      esATiempo: true,
      fechaObj: f,
      ventana
    };
  }

  return {
    estado: 'destiempo',
    etiqueta: `A Destiempo (Fin plazo: ${ventana.textoRango.split(' al ')[1] || ''})`,
    color: '#f59e0b', // Amber / Warning
    esATiempo: false,
    fechaObj: f,
    ventana
  };
}

export default function GraficaTiemposPauteoUI({ tareas = [], alSeleccionarPropiedad }) {
  const [filtroAgente, setFiltroAgente] = useState('todos');
  const [filtroEstadoTiempo, setFiltroEstadoTiempo] = useState('todos'); // 'todos' | 'en_tiempo' | 'destiempo'
  const [busqueda, setBusqueda] = useState('');
  const [paginaActual, setPaginaActual] = useState(1);
  const elementosPorPagina = 10;

  // 1. Procesamiento y cálculo de métricas
  const analisis = useMemo(() => {
    let enTiempo = 0;
    let aDestiempo = 0;
    let sinFecha = 0;

    const mapaAgentes = {};
    const mapaDias = {};

    const itemsProcesados = tareas.map((item) => {
      const fechaCreacion = item.fecha_creacion;
      const clasificacion = clasificarPautaPorFecha(fechaCreacion);

      if (clasificacion.estado === 'en_tiempo') enTiempo++;
      else if (clasificacion.estado === 'destiempo') aDestiempo++;
      else sinFecha++;

      // Agrupar por agente
      const idAgente = String(item.usuarios?.id_usuario || item.id_agente || 'sin-asignar');
      const nombreAgente = item.usuarios?.nombre || (item.id_agente ? `Agente #${item.id_agente}` : 'General / Sin Agente');

      if (!mapaAgentes[idAgente]) {
        mapaAgentes[idAgente] = {
          id: idAgente,
          nombre: nombreAgente,
          total: 0,
          enTiempo: 0,
          aDestiempo: 0,
          sinFecha: 0
        };
      }
      mapaAgentes[idAgente].total++;
      if (clasificacion.estado === 'en_tiempo') mapaAgentes[idAgente].enTiempo++;
      else if (clasificacion.estado === 'destiempo') mapaAgentes[idAgente].aDestiempo++;
      else mapaAgentes[idAgente].sinFecha++;

      // Agrupar por día para línea cronológica
      if (fechaCreacion) {
        const fechaCorta = fechaCreacion.substring(0, 10); // YYYY-MM-DD
        if (!mapaDias[fechaCorta]) {
          mapaDias[fechaCorta] = { fecha: fechaCorta, enTiempo: 0, aDestiempo: 0, total: 0 };
        }
        mapaDias[fechaCorta].total++;
        if (clasificacion.estado === 'en_tiempo') mapaDias[fechaCorta].enTiempo++;
        else mapaDias[fechaCorta].aDestiempo++;
      }

      return {
        ...item,
        clasificacion
      };
    });

    const total = itemsProcesados.length;
    const porcentajeEnTiempo = total > 0 ? ((enTiempo / total) * 100).toFixed(1) : 0;
    const porcentajeDestiempo = total > 0 ? ((aDestiempo / total) * 100).toFixed(1) : 0;

    // Lista ordenada de días para la gráfica
    const diasOrdenados = Object.values(mapaDias).sort((a, b) => a.fecha.localeCompare(b.fecha));

    // Lista de agentes ordenados por total de pauteos
    const listaAgentes = Object.values(mapaAgentes).sort((a, b) => b.total - a.total);

    return {
      total,
      enTiempo,
      aDestiempo,
      sinFecha,
      porcentajeEnTiempo,
      porcentajeDestiempo,
      itemsProcesados,
      diasOrdenados,
      listaAgentes
    };
  }, [tareas]);

  // 2. Filtrado para la tabla detallada
  const itemsFiltrados = useMemo(() => {
    return analisis.itemsProcesados.filter((item) => {
      const matchAgente =
        filtroAgente === 'todos' ||
        String(item.usuarios?.id_usuario || item.id_agente) === filtroAgente;

      const matchEstado =
        filtroEstadoTiempo === 'todos' ||
        item.clasificacion.estado === filtroEstadoTiempo;

      const q = busqueda.toLowerCase().trim();
      const matchBusqueda =
        !q ||
        (item.nombre_propiedad && item.nombre_propiedad.toLowerCase().includes(q)) ||
        (item.usuarios?.nombre && item.usuarios.nombre.toLowerCase().includes(q));

      return matchAgente && matchEstado && matchBusqueda;
    });
  }, [analisis.itemsProcesados, filtroAgente, filtroEstadoTiempo, busqueda]);

  // Paginación
  const totalPaginas = Math.max(1, Math.ceil(itemsFiltrados.length / elementosPorPagina));
  const paginaSegura = Math.min(Math.max(1, paginaActual), totalPaginas);
  const itemsPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * elementosPorPagina;
    return itemsFiltrados.slice(inicio, inicio + elementosPorPagina);
  }, [itemsFiltrados, paginaSegura, elementosPorPagina]);

  // Dimensiones para gráfico de barras timeline
  const maximoDia = Math.max(...analisis.diasOrdenados.map((d) => d.total), 1);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* ── 1. Resumen de Métricas KPI ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Pauteos */}
        <div
          className="p-4 sm:p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid var(--color-outline-variant)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-outline">
              Total Pauteos
            </span>
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center material-symbols-outlined text-[20px]"
              style={{ background: 'var(--color-primary-fixed)', color: 'var(--color-primary)' }}
            >
              ads_click
            </span>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {analisis.total}
            </span>
            <p className="text-[11px] text-outline mt-0.5">
              Requerimientos ingresados en este ciclo
            </p>
          </div>
        </div>

        {/* Pauteos A Tiempo */}
        <div
          className="p-4 sm:p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid rgba(16,185,129,0.3)',
            boxShadow: '0 1px 4px rgba(16,185,129,0.08)'
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              A Tiempo (5 días hábiles desde el 28)
            </span>
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center material-symbols-outlined text-[20px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              check_circle
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div>
              <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {analisis.enTiempo}
              </span>
              <p className="text-[11px] text-outline mt-0.5">5 días hábiles (excluye sábados y domingos)</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              {analisis.porcentajeEnTiempo}%
            </span>
          </div>
        </div>

        {/* Pauteos A Destiempo */}
        <div
          className="p-4 sm:p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid rgba(245,158,11,0.3)',
            boxShadow: '0 1px 4px rgba(245,158,11,0.08)'
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              A Destiempo (Posteriores)
            </span>
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center material-symbols-outlined text-[20px] bg-amber-500/10 text-amber-600 dark:text-amber-400"
            >
              history_toggle_off
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div>
              <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                {analisis.aDestiempo}
              </span>
              <p className="text-[11px] text-outline mt-0.5">Ingresados fuera de ventana</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
              {analisis.porcentajeDestiempo}%
            </span>
          </div>
        </div>

        {/* Proporción Comparativa */}
        <div
          className="p-4 sm:p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid var(--color-outline-variant)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-outline">
              Cumplimiento de Plazo
            </span>
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center material-symbols-outlined text-[20px]"
              style={{ background: 'var(--color-surface-container-high)', color: 'var(--color-on-surface)' }}
            >
              donut_large
            </span>
          </div>
          <div className="mt-3">
            <div className="w-full bg-surface-container h-3 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${analisis.porcentajeEnTiempo}%`, background: '#10b981' }}
                title={`A tiempo: ${analisis.porcentajeEnTiempo}%`}
              />
              <div
                style={{ width: `${analisis.porcentajeDestiempo}%`, background: '#f59e0b' }}
                title={`A destiempo: ${analisis.porcentajeDestiempo}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold mt-2 text-outline">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> {analisis.porcentajeEnTiempo}% En tiempo
              </span>
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span> {analisis.porcentajeDestiempo}% Destiempo
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Gráficos Comparativos: Evolución Temporal y Por Agente ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Ingreso cronológico por día */}
        <div
          className="p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid var(--color-outline-variant)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.05)'
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[18px]">calendar_month</span>
                Cronograma de Ingresos por Día
              </h3>
              <p className="text-xs text-outline mt-0.5">
                Verde: 5 días hábiles desde el 28 (En tiempo) | Ámbar: Agregados posteriores (Destiempo)
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-surface-container text-outline">
              {analisis.diasOrdenados.length} días activos
            </span>
          </div>

          {analisis.diasOrdenados.length === 0 ? (
            <div className="py-12 text-center text-xs text-outline">
              No hay fechas registradas para los requerimientos actuales.
            </div>
          ) : (
            <div className="space-y-2.5 pt-2">
              {analisis.diasOrdenados.map((dia) => {
                const enTiempoPct = (dia.enTiempo / maximoDia) * 100;
                const destiempoPct = (dia.aDestiempo / maximoDia) * 100;
                const [yyyy, mm, dd] = dia.fecha.split('-');
                const etiquetaDia = `${dd}/${mm}`;

                return (
                  <div key={dia.fecha} className="flex items-center gap-3 text-xs">
                    <span className="w-12 text-[11px] font-semibold text-outline text-right shrink-0">
                      {etiquetaDia}
                    </span>
                    <div className="flex-1 bg-surface-container h-5 rounded-md overflow-hidden flex relative">
                      {dia.enTiempo > 0 && (
                        <div
                          style={{ width: `${enTiempoPct}%` }}
                          className="bg-emerald-500 h-full flex items-center justify-center text-[10px] font-bold text-white transition-all"
                          title={`${dia.enTiempo} a tiempo`}
                        >
                          {dia.enTiempo >= 2 ? dia.enTiempo : ''}
                        </div>
                      )}
                      {dia.aDestiempo > 0 && (
                        <div
                          style={{ width: `${destiempoPct}%` }}
                          className="bg-amber-500 h-full flex items-center justify-center text-[10px] font-bold text-white transition-all"
                          title={`${dia.aDestiempo} a destiempo`}
                        >
                          {dia.aDestiempo >= 2 ? dia.aDestiempo : ''}
                        </div>
                      )}
                    </div>
                    <span className="w-10 text-[11px] font-bold text-on-surface text-left shrink-0">
                      {dia.total} req
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-center gap-6 pt-4 mt-4 border-t text-xs font-medium text-outline"
            style={{ borderColor: 'var(--color-outline-variant)' }}>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> En tiempo (5 días hábiles desde el 28)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span> A destiempo
            </span>
          </div>
        </div>

        {/* Gráfico 2: Comparativa de Cumplimiento por Agente */}
        <div
          className="p-5 rounded-2xl flex flex-col justify-between"
          style={{
            background: 'var(--color-surface-container-lowest)',
            border: '1px solid var(--color-outline-variant)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.05)'
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[18px]">group</span>
                Cumplimiento por Agente
              </h3>
              <p className="text-xs text-outline mt-0.5">
                Distribución de pauteos enviados en tiempo vs fuera de plazo
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-surface-container text-outline">
              {analisis.listaAgentes.length} agentes
            </span>
          </div>

          <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
            {analisis.listaAgentes.map((ag) => {
              const maxAgente = ag.total;
              const pctTiempo = maxAgente > 0 ? (ag.enTiempo / maxAgente) * 100 : 0;
              const pctDestiempo = maxAgente > 0 ? (ag.aDestiempo / maxAgente) * 100 : 0;

              return (
                <div key={ag.id} className="p-2.5 rounded-xl border"
                  style={{
                    background: 'var(--color-surface-container-low)',
                    borderColor: 'var(--color-outline-variant)'
                  }}>
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                    <span className="text-on-surface truncate max-w-[200px]">{ag.nombre}</span>
                    <span className="text-outline text-[11px]">
                      <strong className="text-on-surface">{ag.total}</strong> pauteos ({ag.enTiempo} en tiempo / {ag.aDestiempo} destiempo)
                    </span>
                  </div>
                  <div className="w-full bg-surface-container h-2.5 rounded-full overflow-hidden flex">
                    <div style={{ width: `${pctTiempo}%`, background: '#10b981' }} />
                    <div style={{ width: `${pctDestiempo}%`, background: '#f59e0b' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-3 mt-3 border-t text-[11px] text-outline"
            style={{ borderColor: 'var(--color-outline-variant)' }}>
            <span>Ordenado por mayor volumen total</span>
            <span className="font-semibold text-emerald-600">Meta recomendada: 100% en tiempo</span>
          </div>
        </div>
      </div>

      {/* ── 3. Tabla Detallada con Filtros y Comparación ── */}
      <div
        className="rounded-2xl p-5 shadow-xs space-y-4"
        style={{
          background: 'var(--color-surface-container-lowest)',
          border: '1px solid var(--color-outline-variant)',
          boxShadow: '0 1px 4px rgba(0,0,0,0.05)'
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[18px]">format_list_bulleted</span>
              Detalle de Pauteos Añadidos ({itemsFiltrados.length})
            </h3>
            <p className="text-xs text-outline mt-0.5">
              Revisa cada propiedad con su fecha exacta de ingreso y estado de cumplimiento
            </p>
          </div>

          {/* Filtros de tabla */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro Estado */}
            <select
              value={filtroEstadoTiempo}
              onChange={(e) => {
                setFiltroEstadoTiempo(e.target.value);
                setPaginaActual(1);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer border"
              style={{
                background: 'var(--color-surface-container-low)',
                borderColor: 'var(--color-outline-variant)',
                color: 'var(--color-on-surface)'
              }}
            >
              <option value="todos">Todos los plazos ({analisis.total})</option>
              <option value="en_tiempo">A Tiempo ({analisis.enTiempo})</option>
              <option value="destiempo">A Destiempo ({analisis.aDestiempo})</option>
            </select>

            {/* Filtro Agente */}
            <select
              value={filtroAgente}
              onChange={(e) => {
                setFiltroAgente(e.target.value);
                setPaginaActual(1);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer border max-w-[180px]"
              style={{
                background: 'var(--color-surface-container-low)',
                borderColor: 'var(--color-outline-variant)',
                color: 'var(--color-on-surface)'
              }}
            >
              <option value="todos">Todos los agentes</option>
              {analisis.listaAgentes.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.nombre} ({ag.total})
                </option>
              ))}
            </select>

            {/* Buscador */}
            <input
              type="text"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPaginaActual(1);
              }}
              placeholder="Buscar propiedad..."
              className="px-3 py-1.5 rounded-xl text-xs focus:outline-none border w-40 sm:w-48"
              style={{
                background: 'var(--color-surface-container-low)',
                borderColor: 'var(--color-outline-variant)',
                color: 'var(--color-on-surface)'
              }}
            />
          </div>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-bold uppercase tracking-wider text-outline"
                style={{ borderColor: 'var(--color-outline-variant)' }}
              >
                <th className="py-2.5 px-3">Propiedad</th>
                <th className="py-2.5 px-3">Agente</th>
                <th className="py-2.5 px-3">Fecha de Ingreso</th>
                <th className="py-2.5 px-3 text-center">Estado de Tiempo</th>
                <th className="py-2.5 px-3">Estado Pauta</th>
                <th className="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--color-outline-variant)' }}>
              {itemsPaginados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-outline">
                    No se encontraron pauteos con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                itemsPaginados.map((item) => {
                  const cm = (Array.isArray(item.tareas_cm) ? item.tareas_cm[0] : item.tareas_cm) || {};
                  const fechaObj = item.clasificacion.fechaObj;
                  const fechaTexto = fechaObj
                    ? fechaObj.toLocaleDateString('es-BO', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                    : 'Sin registro';

                  return (
                    <tr
                      key={item.id_requerimiento}
                      className="hover:bg-surface-container-low transition-colors"
                    >
                      <td className="py-3 px-3 font-semibold text-on-surface">
                        <div className="max-w-[220px] truncate" title={item.nombre_propiedad}>
                          {item.nombre_propiedad || `Requerimiento #${item.id_requerimiento}`}
                        </div>
                        {item.ubicacion && (
                          <span className="text-[10px] text-outline block truncate">
                            {item.ubicacion}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-on-surface">
                        {item.usuarios?.nombre || (item.id_agente ? `Agente #${item.id_agente}` : 'General')}
                      </td>
                      <td className="py-3 px-3 text-outline font-medium">
                        {fechaTexto}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${item.clasificacion.esATiempo
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {item.clasificacion.esATiempo ? 'check' : 'warning'}
                          </span>
                          {item.clasificacion.esATiempo ? 'A Tiempo' : 'A Destiempo'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-surface-container text-on-surface">
                          {cm.estado || 'Por Hacer'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {alSeleccionarPropiedad && (
                          <button
                            type="button"
                            onClick={() => alSeleccionarPropiedad(item)}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-primary hover:bg-primary-fixed/20 transition-all cursor-pointer"
                          >
                            Ver detalle
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Controles de Paginación */}
        {itemsFiltrados.length > elementosPorPagina && (
          <div
            className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t text-xs"
            style={{ borderColor: 'var(--color-outline-variant)' }}
          >
            <span className="text-outline">
              Mostrando <strong>{(paginaSegura - 1) * elementosPorPagina + 1}</strong> -{' '}
              <strong>{Math.min(paginaSegura * elementosPorPagina, itemsFiltrados.length)}</strong> de{' '}
              <strong>{itemsFiltrados.length}</strong> pauteos
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                disabled={paginaSegura === 1}
                className="px-2.5 py-1 rounded-lg font-semibold border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-container"
                style={{
                  background: 'var(--color-surface-container-low)',
                  borderColor: 'var(--color-outline-variant)',
                  color: 'var(--color-on-surface)'
                }}
              >
                Anterior
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((num) => {
                  const esActiva = num === paginaSegura;
                  // Si hay muchas páginas, mostrar sólo rango cercano
                  if (
                    totalPaginas > 7 &&
                    num !== 1 &&
                    num !== totalPaginas &&
                    Math.abs(num - paginaSegura) > 1
                  ) {
                    if (num === 2 || num === totalPaginas - 1) {
                      return <span key={num} className="px-1 text-outline">...</span>;
                    }
                    return null;
                  }

                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPaginaActual(num)}
                      className="w-7 h-7 rounded-lg font-semibold text-xs transition-all cursor-pointer"
                      style={{
                        background: esActiva
                          ? 'var(--color-primary-container)'
                          : 'var(--color-surface-container-low)',
                        color: esActiva ? 'white' : 'var(--color-on-surface)',
                        border: esActiva
                          ? 'none'
                          : '1px solid var(--color-outline-variant)'
                      }}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
                disabled={paginaSegura === totalPaginas}
                className="px-2.5 py-1 rounded-lg font-semibold border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-container"
                style={{
                  background: 'var(--color-surface-container-low)',
                  borderColor: 'var(--color-outline-variant)',
                  color: 'var(--color-on-surface)'
                }}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
