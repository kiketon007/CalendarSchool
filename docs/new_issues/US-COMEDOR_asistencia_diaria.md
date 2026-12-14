# Módulo: Asistencia al comedor

Tres historias, a implementar en este orden: 1 → 2 → 3.

## Contexto

- El alumno ya guarda si come en el comedor (`cafeteria`), su tipo de comida (`food_type`), la beca (`scholarship`) y sus observaciones (`observations`), según `MODELO_DATOS.md`. La dieta especial se indica en `food_type` y `observations`.
- El curso escolar y el calendario de días lectivos están fuera del MVP actual (`PRD_CalendarSchool.md`). Esta ampliación, validada por el responsable de producto, los introduce solo para el comedor.
- El «calendario del comedor» no es el «calendario base» existente, que es la estructura de la jornada semanal.
- Impacto en lo existente: hoy, poner `cafeteria = false` borra `scholarship` y `food_type` (CHECK `students_cafeteria_check`). La historia 2 exige conservarlos, por lo que cambia esa regla de `school-students`.
- Al borrar un alumno se conservan sus registros de asistencia con su identificador y la clase del día, sin su nombre ni apellidos, porque ningún informe los usa: no hay informe por alumno de momento.
- El calendario debe poder asociarse a etapas en el futuro; no se implementan ahora.
- Quien pasa lista (`MEMBER`) no puede consultar el calendario (US-COMEDOR-1, criterio 12); por eso la US-COMEDOR-2, criterio 6, le da el estado del día sin exponer calendario ni precios.

---

## US-COMEDOR-1: Configurar el calendario del comedor

### Historia de usuario

Como administrador del colegio, quiero configurar el calendario del comedor de un curso escolar con sus días festivos, sin comedor y el precio del menú, para que se sepa en qué días se pasa lista y cuánto cuesta cada día de comedor.

### Criterios de aceptación

1. **Crear el calendario con fines de semana automáticos**
   - Dado que soy administrador y el colegio no tiene calendario del comedor vigente,
   - Cuando creo el calendario «2026-2027» con un precio por persona y día y sin cambiar el periodo propuesto, que por defecto va del 1 de septiembre al 30 de junio [Asumido: fechas exactas],
   - Entonces queda vigente, con todos los sábados y domingos del periodo marcados automáticamente como «sin comedor» y sin poder desmarcarse.

2. **Validar el periodo**
   - Dado que estoy creando o editando un calendario,
   - Cuando la fecha de fin es anterior a la de inicio, o el periodo dura más de 12 meses [Asumido: límite de 12 meses],
   - Entonces se rechaza con un error de validación; un periodo que empieza antes de hoy sí se admite.

3. **Marcar festivos y días sin comedor**
   - Dado que existe el calendario vigente «2026-2027»,
   - Cuando marco como sin comedor el rango del 21 de diciembre al 6 de enero y los días sueltos 9 y 12 de octubre, 7 y 8 de diciembre, y 8 y 9 de abril,
   - Entonces todos esos días, extremos incluidos, quedan sin comedor; si un rango se solapa con fines de semana o con días ya marcados no se duplica nada; y una fecha fuera del periodo, o un rango con el inicio posterior al fin, se rechaza con un error de validación.

4. **Rechazar marcar un día que ya tiene lista**
   - Dado que el 14 de octubre ya tiene lista de asistencia pasada en alguna clase,
   - Cuando intento marcar ese día, o un rango que lo incluye, como sin comedor,
   - Entonces se rechaza con un error que lista los días afectados y no se marca ningún día del rango.

5. **Desmarcar un día o un rango**
   - Dado que el 9 de octubre está marcado como sin comedor,
   - Cuando lo desmarco,
   - Entonces vuelve a ser día de comedor; y los sábados y domingos no se pueden desmarcar.

6. **Modificar el periodo**
   - Dado que el calendario vigente va del 1 de septiembre al 30 de junio y hay listas pasadas hasta el 20 de marzo,
   - Cuando amplío el fin del periodo,
   - Entonces los fines de semana del tramo nuevo se marcan automáticamente; y si acorto el fin del periodo por debajo del 20 de marzo se rechaza y no se modifica nada.

7. **Un calendario vigente por colegio**
   - Dado que el colegio tiene vigente el calendario «2026-2027»,
   - Cuando intento crear el calendario «2027-2028»,
   - Entonces se rechaza con un error que indica que ya hay uno vigente, y no se archiva el existente.

8. **Archivar manualmente**
   - Dado que el calendario «2026-2027» es el vigente y hay días de comedor pasados sin lista,
   - Cuando lo archivo,
   - Entonces se me avisa de cuáles son esos días y debo confirmar; al confirmar queda archivado, conservado y consultable en solo lectura, sin poder modificarse, y ya puedo crear el calendario «2027-2028». [Asumido: sin calendario vigente no se puede pasar lista]

9. **Precio por persona y día**
   - Dado que creo o edito el calendario vigente,
   - Cuando indico el precio por persona y día,
   - Entonces es obligatorio al crear, en euros con hasta 2 decimales y entre 0,00 y 99,99 [Asumido: euros y límites], y un valor fuera de rango o con más decimales se rechaza; el precio inicial queda grabado en todos los días del periodo, de modo que ningún día de comedor se queda sin precio, aunque el calendario se cree con el curso ya empezado.

10. **Cambio de precio e inmutabilidad**
    - Dado que el calendario vigente tiene fijado el precio 6,50 y hoy es 10 de noviembre en hora de Madrid [Asumido: zona horaria Europa/Madrid],
    - Cuando cambio el precio a 7,00,
    - Entonces los días hasta el 10 de noviembre, incluido, conservan 6,50, el 11 de noviembre y los siguientes pasan a 7,00, y el precio grabado de un día no se puede modificar después, ni siquiera por un administrador; si cambio el precio dos veces el mismo día, vale el último.

11. **Consultar el calendario**
    - Dado que soy administrador,
    - Cuando consulto el calendario vigente o la lista de archivados,
    - Entonces veo el periodo, los días sin comedor y el precio de cada día; y un calendario de otro colegio responde `404`.

12. **Solo el administrador configura**
    - Dado que soy un usuario `MEMBER`,
    - Cuando intento crear, editar, archivar o consultar el calendario, marcar días o cambiar el precio,
    - Entonces la API responde `403` y no se modifica nada.

---

## US-COMEDOR-2: Pasar lista del comedor de una clase

### Historia de usuario

Como usuario del colegio, quiero pasar lista cada día de comedor a los alumnos de una clase que comen en el comedor, para dejar registrado quién ha asistido.

### Criterios de aceptación

1. **Panel de asistencia de la clase**
   - Dado que hoy es día de comedor del calendario vigente y la clase «1º A» tiene 25 alumnos, 12 de ellos con `cafeteria = true`,
   - Cuando abro el panel de asistencia de «1º A»,
   - Entonces veo solo esos 12 alumnos, por orden alfabético y sin ningún asistente marcado; los que tienen beca llevan un color de fondo predeterminado sobre su nombre y además un icono o texto accesible «Beca», de modo que el color no es la única señal; y el panel no muestra `food_type` ni `observations`. Si la clase no tiene ningún alumno con comedor, veo un mensaje que lo indica y no un error.

2. **Guardar la lista del día**
   - Dado que he marcado a 10 de los 12 alumnos como asistentes,
   - Cuando guardo la lista,
   - Entonces queda registrada como la lista de «1º A» de hoy; si guardo sin marcar a nadie, la lista también queda creada con 0 asistentes, a diferencia de una clase a la que no se le ha pasado lista; y si vuelvo a guardar, se actualiza la misma lista sin duplicar a ningún alumno.

3. **Dos usuarios pasan lista a la vez**
   - Dado que dos usuarios tienen abierto el panel de «1º A» de hoy,
   - Cuando el primero marca a Ana y guarda, y el segundo marca a Luis y guarda,
   - Entonces los dos constan como asistentes, porque cada alumno se guarda por separado y la lista entera no se reemplaza.

4. **Marcar a todos de una vez**
   - Dado que el panel de «1º A» muestra 12 alumnos sin marcar,
   - Cuando pulso «Marcar a todos»,
   - Entonces los 12 quedan marcados como asistentes y puedo desmarcar a cualquiera de ellos antes de guardar.

5. **Días en los que no se puede pasar lista**
   - Dado que hoy es sábado, domingo, un día festivo o sin comedor, o el colegio no tiene calendario vigente,
   - Cuando intento abrir o guardar el panel de asistencia,
   - Entonces no se permite y se me indica el motivo.

6. **Alumno con comedor y sin clase**
   - Dado que un alumno tiene `cafeteria = true` y no tiene clase asignada,
   - Cuando se pasa lista en cualquier clase,
   - Entonces no aparece en ningún panel, no se le puede pasar lista y no cuenta en ningún informe.

7. **Días futuros**
   - Dado que mañana es día de comedor,
   - Cuando intento pasar lista de mañana, siendo `ADMIN` o `MEMBER`,
   - Entonces se rechaza con un error y no se crea ninguna lista.

8. **Cambio de día mientras el panel está abierto**
   - Dado que abrí el panel de «1º A» el lunes a las 23:58 y a las 00:02 ya es martes en hora de Madrid [Asumido: zona horaria Europa/Madrid],
   - Cuando guardo la lista del lunes siendo `MEMBER`,
   - Entonces se rechaza porque ya no es el día en curso; un `ADMIN` sí puede guardarla como corrección de un día pasado.

9. **Añadir un alumno de la misma clase sin comedor**
   - Dado que «1º A» tiene un alumno con `cafeteria = false`,
   - Cuando lo añado a la lista de hoy y lo marco como asistente,
   - Entonces consta como asistente de hoy, marcado como «añadido» en el registro, y cuenta en el recuento y el coste de ese día, sin cambiar su ficha; solo puedo añadir alumnos de esa misma clase, no puedo añadirlo dos veces y puedo quitarlo de la lista de hoy si me he equivocado.

10. **Corregir o crear la lista de un día pasado**
    - Dado que existe la lista de un día pasado del calendario vigente, o que ese día fue de comedor y no se pasó lista,
    - Cuando un administrador la corrige o la crea,
    - Entonces el panel muestra a los alumnos con asistencia registrada ese día junto con los que tienen comedor ahora, permite añadir alumnos de la clase, y los cambios se guardan; y si lo intenta un `MEMBER`, la API responde `403`, ya que un `MEMBER` solo puede pasar o corregir la lista del día en curso.

11. **Calendario archivado**
    - Dado que el calendario «2026-2027» está archivado,
    - Cuando cualquier usuario, incluido un administrador, intenta pasar o corregir una lista de uno de sus días,
    - Entonces se rechaza con un error y no se modifica nada.

12. **Baja del comedor**
    - Dado que un alumno tiene beca y tipo de comida,
    - Cuando se pone su casilla `cafeteria` a `false`,
    - Entonces ya no aparece por defecto en el panel de su clase, conserva `scholarship` y `food_type` sin borrarlos, y sus asistencias ya registradas se conservan. [Asumido: las asistencias pasadas no se borran]

13. **Cambio de clase del alumno**
    - Dado que Ana asistió el lunes desde «1º A» y el martes se la pasa a «1º B»,
    - Cuando consulto los recuentos del lunes,
    - Entonces su asistencia sigue contando en «1º A», porque cada registro guarda la clase del día en que se pasó lista.

14. **Borrado de un alumno con asistencias**
    - Dado que un alumno tiene asistencias registradas,
    - Cuando se borra de la aplicación,
    - Entonces sus registros de asistencia se conservan con su identificador y la clase del día, sin guardar su nombre ni apellidos, y siguen contando en los recuentos y el coste.

15. **Saber si hoy hay comedor sin acceder al calendario**
    - Dado que soy un usuario `MEMBER`, que no puede consultar el calendario del comedor, y el colegio tiene un calendario vigente,
    - Cuando abro la sección de asistencia,
    - Entonces la API me indica solo si hoy hay comedor (sí o no, y el motivo cuando es no: fin de semana, festivo o sin calendario vigente), sin devolver el calendario, sus días marcados ni ningún precio.

16. **Sesión y aislamiento por colegio**
    - Dado que no tengo sesión válida, o que la clase pertenece a otro colegio,
    - Cuando intento abrir o guardar su panel de asistencia,
    - Entonces la API responde `401` sin sesión y `404` para la clase de otro colegio, sin revelar si existe, y no se modifica nada.

17. **Registro de quién pasa lista**
    - Dado que un usuario guarda o corrige una lista,
    - Cuando se guarda,
    - Entonces queda registrado quién lo hizo y cuándo. [Asumido: quién puede consultar ese registro queda por decidir]

18. **Guardado fallido y cambios sin guardar**
    - Dado que he marcado asistentes y la conexión falla al guardar,
    - Cuando pulso «Guardar»,
    - Entonces veo un mensaje de error, las marcas siguen en pantalla, el botón está bloqueado mientras se envía para evitar un doble envío, y si intento salir de la página con cambios sin guardar se me avisa.

19. **Datos de menores y uso en móvil**
    - Dado que se pasa lista en un móvil de 360 px de ancho,
    - Cuando uso el panel,
    - Entonces no hay desplazamiento horizontal y los nombres de los alumnos no aparecen en los logs del servidor.

---

## US-COMEDOR-3: Recuentos e informe de coste del comedor

### Historia de usuario

Como administrador del colegio, quiero ver el recuento de asistentes al comedor por día, por mes y de todo el calendario, junto con su coste total, para saber cuántos alumnos comen y cuánto cuesta.

### Criterios de aceptación

1. **Recuento por día**
   - Dado que se ha pasado lista el lunes en «1º A» con 10 asistentes y en «1º B» con 8,
   - Cuando consulto el recuento de ese lunes,
   - Entonces, si soy administrador, veo 10 en «1º A», 8 en «1º B» y 18 en total, contando también a los alumnos añadidos a mano; y si soy `MEMBER`, veo únicamente el total de asistentes del día, 18, sin desglose por clase ni precio, y la API responde `403` si pido recuentos por clase, por mes o por calendario, informes o precios. [Asumido: el `MEMBER` ve el total solo del día en curso]

2. **Recuento por mes y por calendario**
   - Dado que hay listas pasadas en varios meses del calendario vigente o de uno archivado,
   - Cuando consulto el recuento de un mes o del calendario completo,
   - Entonces veo la suma de asistentes de esos días, y también por clase; y si el mes está en curso, se indica que las cifras llegan «hasta hoy». [Asumido: mes natural en hora de Madrid]

3. **Coste con el precio de cada día**
   - Dado que el lunes hubo 3 asistentes con precio 6,50 y el martes 2 con precio 7,00,
   - Cuando consulto el coste de esos dos días,
   - Entonces el total es 33,50 €, calculado con el precio grabado de cada día, y los alumnos con beca cuentan igual que el resto; los importes se muestran en euros con 2 decimales y coma decimal, y se suman en céntimos para que no haya errores de redondeo. [Asumido: euros]

4. **Días pendientes, sin lista y sin comedor**
   - Dado que un día de comedor pasado no tiene lista, otro la tiene con 0 asistentes, y hoy todavía no se ha pasado lista,
   - Cuando consulto el recuento del mes,
   - Entonces el primero aparece como «sin lista», el segundo como 0 asistentes, y hoy y los días futuros como «pendiente»; los días sin comedor no aparecen ni suman.

5. **Corrección de un día pasado**
   - Dado que un administrador corrige la lista de un día pasado,
   - Cuando vuelvo a consultar el recuento y el coste,
   - Entonces reflejan la corrección usando el precio grabado de ese día.

6. **Alumno borrado**
   - Dado que Ana asistió el lunes a «1º A» y después se borra su ficha de alumno,
   - Cuando consulto el recuento y el coste de ese lunes,
   - Entonces su asistencia sigue contando en el total, en «1º A» y en el coste.

7. **Alumno que cambió de clase**
   - Dado que Ana asistió el lunes desde «1º A» y el martes se la pasa a «1º B»,
   - Cuando consulto el recuento por clase del lunes,
   - Entonces su asistencia cuenta en «1º A», que es la clase guardada en su registro de ese día, y no en «1º B».

8. **Calendario archivado**
   - Dado que el calendario «2026-2027» está archivado,
   - Cuando un administrador consulta sus recuentos y su coste por día, por mes o del calendario completo,
   - Entonces los ve con las mismas cifras, en solo lectura, y un `MEMBER` recibe `403`.

9. **Clases sin lista en un día**
   - Dado que el lunes «1º A» pasó lista y «1º B» no, y que «1º C» no tiene ningún alumno con comedor,
   - Cuando un administrador consulta el recuento de ese lunes,
   - Entonces ve «1º B» y «1º C» como «sin lista» y el total del día señalado como incompleto; «1º C» deja de aparecer como «sin lista» cuando alguien guarda su lista con 0 asistentes, porque se espera lista de todas las clases.

10. **Coste registrado y días sin lista**
    - Dado que hay 4 días de comedor pasados sin lista en el calendario,
    - Cuando un administrador consulta el coste del calendario,
    - Entonces el coste se presenta como «coste registrado» e indica que hay 4 días pasados sin lista que no suman.

11. **Exportar el informe a HTML para imprimir en A4**
    - Dado que soy administrador y consulto el recuento y el coste de un día, un mes o del calendario completo,
    - Cuando lo exporto,
    - Entonces obtengo un documento HTML preparado para imprimir en papel A4, con los mismos recuentos y costes de pantalla, sin menús ni botones; y un `MEMBER` recibe `403`.

12. **Sesión y aislamiento por colegio**
    - Dado que no tengo sesión válida, o que el calendario pertenece a otro colegio,
    - Cuando consulto o exporto sus recuentos o su coste,
    - Entonces la API responde `401` sin sesión y `404` para el calendario de otro colegio, sin revelar si existe.

13. **Clase renombrada o borrada**
    - Dado que Ana asistió el lunes a «1º A» y después la clase se renombra a «1º Primaria A» o se borra su curso,
    - Cuando un administrador consulta el recuento por clase de ese lunes o lo exporta,
    - Entonces sigue viendo «1º A» con su curso de entonces, porque cada registro guarda el nombre de la clase y del curso del día en que se pasó lista.

14. **Tiempo de respuesta**
    - Dado que un colegio de 1.000 alumnos tiene un calendario completo con todas sus listas,
    - Cuando un administrador consulta el recuento y el coste del calendario completo,
    - Entonces la respuesta tarda menos de 1 segundo. [Asumido: umbral de 1 segundo]
