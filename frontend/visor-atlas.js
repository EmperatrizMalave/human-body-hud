// Marcas sobre las fotos del atlas. Siguen el cuerpo de cada imagen
// para que el músculo del ejercicio se vea. No son un corte anatómico certificado.

function elipse(cx, cy, rx, ry) {
    const kx = Math.round(rx * 0.55);
    const ky = Math.round(ry * 0.55);
    const izquierda = cx - rx;
    const derecha = cx + rx;
    const arriba = cy - ry;
    const abajo = cy + ry;
    return `M${izquierda} ${cy}C${izquierda} ${cy - ky} ${cx - kx} ${arriba} ${cx} ${arriba}C${cx + kx} ${arriba} ${derecha} ${cy - ky} ${derecha} ${cy}C${derecha} ${cy + ky} ${cx + kx} ${abajo} ${cx} ${abajo}C${cx - kx} ${abajo} ${izquierda} ${cy + ky} ${izquierda} ${cy}Z`;
}

function par(izquierda, derecha) {
    return `${elipse(...izquierda)} ${elipse(...derecha)}`;
}

const cuadricepsMujer = "M318 488C312 540 322 595 334 642C354 656 376 654 398 638C412 595 410 540 404 488C380 472 342 472 318 488Z M424 488C416 540 426 595 440 642C460 656 482 654 500 638C514 595 512 540 504 488C482 472 446 472 424 488Z";
const gluteosMujer = "M322 400C308 442 314 495 330 532C360 548 390 536 406 508C414 458 404 418 382 396C360 382 336 384 322 400Z M498 400C512 442 506 495 490 532C460 548 430 536 414 508C406 458 416 418 438 396C460 382 484 384 498 400Z";
const isquiosMujer = "M320 562C316 592 324 618 334 640C350 648 372 646 390 634C400 612 398 586 396 562C370 552 342 552 320 562Z M428 562C420 592 428 618 440 640C456 648 478 646 496 634C506 612 504 586 500 562C476 552 448 552 428 562Z";

export const atlasRegiones = {
    mujer: {
        frente: {
            cuello: elipse(410, 176, 16, 14),
            deltoides: par([330, 250, 26, 34], [490, 250, 26, 34]),
            pectorales: par([384, 276, 26, 28], [436, 276, 26, 28]),
            abdominales: "M376 328C366 352 364 378 378 400C396 412 428 412 446 400C460 378 458 352 448 328C432 316 392 316 376 328Z",
            biceps: par([310, 332, 15, 38], [516, 338, 14, 36]),
            antebrazos: par([274, 448, 7, 18], [552, 455, 6, 14]),
            abductores: par([340, 478, 14, 34], [480, 478, 14, 34]),
            aductores: par([388, 548, 12, 40], [436, 548, 12, 40]),
            cuadriceps: cuadricepsMujer,
            gemelos: par([354, 738, 16, 40], [472, 738, 16, 40]),
        },
        espalda: {
            cuello: elipse(410, 172, 16, 16),
            trapecios: elipse(410, 232, 52, 36),
            deltoides: par([322, 255, 18, 30], [498, 255, 18, 30]),
            espalda_media: elipse(410, 348, 36, 34),
            dorsales: par([366, 400, 16, 32], [454, 400, 16, 32]),
            lumbar: elipse(410, 378, 28, 22),
            triceps: par([304, 340, 14, 38], [516, 345, 14, 36]),
            antebrazos: par([274, 448, 7, 18], [552, 455, 6, 14]),
            gluteos: gluteosMujer,
            abductores: par([342, 468, 14, 30], [478, 468, 14, 30]),
            isquiotibiales: isquiosMujer,
            aductores: par([386, 568, 12, 36], [434, 568, 12, 36]),
            gemelos: par([352, 748, 16, 40], [468, 748, 16, 40]),
        },
    },
    hombre: {
        frente: {
            cuello: elipse(384, 156, 20, 16),
            deltoides: par([276, 232, 20, 28], [492, 232, 20, 28]),
            pectorales: par([340, 255, 28, 32], [428, 255, 28, 32]),
            abdominales: "M348 322C332 348 328 372 342 396C362 408 406 408 426 396C440 372 436 348 420 322C400 310 368 310 348 322Z",
            biceps: par([262, 318, 14, 32], [506, 322, 14, 32]),
            antebrazos: par([224, 446, 10, 22], [540, 448, 8, 20]),
            abductores: par([312, 500, 14, 28], [456, 500, 14, 28]),
            aductores: par([348, 578, 12, 36], [420, 578, 12, 36]),
            cuadriceps: par([326, 588, 24, 46], [442, 588, 24, 46]),
            gemelos: par([314, 728, 16, 38], [452, 728, 16, 38]),
        },
        espalda: {
            cuello: elipse(384, 156, 18, 16),
            trapecios: elipse(384, 214, 56, 34),
            deltoides: par([276, 234, 18, 26], [492, 234, 18, 26]),
            espalda_media: elipse(384, 332, 34, 34),
            dorsales: par([336, 378, 16, 34], [432, 378, 16, 34]),
            lumbar: elipse(384, 400, 26, 20),
            triceps: par([262, 322, 14, 32], [508, 326, 14, 32]),
            antebrazos: par([226, 448, 10, 22], [538, 450, 8, 20]),
            gluteos: par([334, 478, 30, 36], [434, 478, 30, 36]),
            abductores: par([310, 498, 14, 26], [458, 498, 14, 26]),
            isquiotibiales: par([328, 592, 22, 44], [440, 592, 22, 44]),
            aductores: par([350, 580, 12, 34], [418, 580, 12, 34]),
            gemelos: par([314, 732, 16, 36], [452, 732, 16, 36]),
        },
    },
};
