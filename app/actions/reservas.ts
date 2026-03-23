"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const EsquemaReserva = z.object({
    nombre: z.string().min(1, "El nombre es obligatorio."),
    correo: z.string().email("El correo no es válido."),
    fecha: z.string().min(1, "La fecha es obligatoria."),
    servicioId: z.coerce.number({ message: "Debe seleccionar un servicio." }),
});

export async function crearReserva(_estadoPrevio: any, formData: FormData) {
    const campos = EsquemaReserva.safeParse({
        nombre: formData.get("nombre"),
        correo: formData.get("correo"),
        fecha: formData.get("fecha"),
        servicioId: formData.get("servicioId"),
    });

    if (!campos.success) {
        return {
        errores: campos.error.flatten().fieldErrors,
        mensaje: "Error de validación.",
        };
    }

    // Obtener el servicio para conocer su duración
    const servicio = await prisma.servicio.findUnique({
        where: { id: campos.data.servicioId },
    });

    if (!servicio) {
        return {
        errores: {},
        mensaje: "El servicio seleccionado no existe.",
        };
    }

    // Calcular el rango de la nueva reserva
    const fechaInicio = new Date(campos.data.fecha);
    const fechaFin = new Date(
        fechaInicio.getTime() + servicio.duracion * 60 * 1000
    );

    // Buscar reservas que se superpongan en el mismo servicio
    const conflicto = await prisma.reserva.findFirst({
        where: {
        servicioId: campos.data.servicioId,
        estado: { not: "cancelada" },
        AND: [
            { fecha: { lt: fechaFin } },
            {
            fecha: {
                gt: new Date(
                fechaInicio.getTime() - servicio.duracion * 60 * 1000
                ),
            },
            },
        ],
        },
    });

    if (conflicto) {
        return {
        errores: {},
        mensaje: `Ya existe una reserva para este servicio en ese horario. Por favor elige otro horario.`,
        };
    }

    await prisma.reserva.create({
        data: {
        nombre: campos.data.nombre,
        correo: campos.data.correo,
        fecha: fechaInicio,
        servicioId: campos.data.servicioId,
        },
    });

    revalidatePath("/reservas");
    redirect("/reservas");
}

export async function eliminarReserva(id: number) {
    try {
        await prisma.reserva.delete({ where: { id } });
        revalidatePath("/reservas");
        return { exito: true };
    } catch {
        return { exito: false, mensaje: "No se pudo eliminar la reserva." };
    }
}

export async function cancelarReserva(id: number) {
    try {
        await prisma.reserva.update({
        where: { id },
        data: { estado: "cancelada" },
        });
        revalidatePath("/reservas");
        return { exito: true };
    } catch {
        return { exito: false, mensaje: "No se pudo cancelar la reserva." };
    }
}

export async function confirmarReserva(id: number) {
    try {
        await prisma.reserva.update({
        where: { id },
        data: { estado: "confirmada" },
        });
        revalidatePath("/reservas");
        return { exito: true };
    } catch {
        return { exito: false, mensaje: "No se pudo confirmar la reserva." };
    }
}