"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { Button } from "@/components/ui/button";
import {
  ALLOWED_SHIPPING_ZONES,
  PAYMENT_METHODS,
  SHIPPING_METHODS,
  STORE_COVERAGE_NOTICE,
} from "@/domain/constants/store.constants";
import type {
  CheckoutCustomerData,
  CreateOrderResult,
  PaymentMethod,
  ShippingMethod,
  ShippingZone,
} from "@/domain/types/order.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { OrderRepository } from "@/repositories/order.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";
import { OrderService, OrderValidationError } from "@/services/order.service";

interface CartDrawerProps {
  readonly onOrderCompleted: () => void;
}

const INITIAL_CUSTOMER: CheckoutCustomerData = {
  fullName: "",
  email: "",
  phone: "",
  shippingMethod: "punto_de_venta",
  shippingZone: "Cuautitlán",
  shippingAddress: "",
  shippingReferences: "",
  paymentMethod: "efectivo",
  notes: "",
};

export function CartDrawer({ onOrderCompleted }: CartDrawerProps) {
  const {
    items,
    isOpen,
    subtotal,
    closeCart,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const [customer, setCustomer] =
    useState<CheckoutCustomerData>(INITIAL_CUSTOMER);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CheckoutCustomerData | "items", string>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] =
    useState<CreateOrderResult | null>(null);

  const handleClose = () => {
    if (confirmedOrder) {
      setConfirmedOrder(null);
    }
    closeCart();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const orderRepository = new OrderRepository(supabase);
      const orderService = new OrderService(orderRepository);

      const result = await orderService.submitCustomerOrder(customer, items);
      setConfirmedOrder(result);
      clearCart();
      setCustomer(INITIAL_CUSTOMER);
      onOrderCompleted();

      // Abre inmediatamente la API oficial de WhatsApp con el mensaje estructurado
      window.open(result.whatsappUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      if (error instanceof OrderValidationError) {
        setFieldErrors(error.fieldErrors);
      } else if (error instanceof Error) {
        setSubmitError(error.message);
      } else {
        setSubmitError(
          "No se pudo procesar tu pedido. Verifica tu conexión e inténtalo nuevamente."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 bg-[#18181B]/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            aria-label="Carrito de pedidos"
            className="fixed inset-y-0 right-0 z-50 flex h-[100dvh] w-full max-w-lg flex-col bg-[#FFFFFF] pb-[env(safe-area-inset-bottom)] shadow-2xl"
          >
            {/* Cabecera del Drawer */}
            <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-white px-6 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFF0F4] text-[#FF2E5B]">
                  <ShoppingBag className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-extrabold text-2xl font-semibold text-[#18181B]">
                    Tu Pedido
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Confirmación directa por WhatsApp
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar carrito"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4E7] text-[#52525B] transition-colors hover:border-[#18181B] hover:text-[#18181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Contenido */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {confirmedOrder ? (
                <div className="flex flex-col items-center rounded-3xl border border-[#A7F3D0] bg-white p-8 text-center shadow-sm">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669]">
                    <CheckCircle2 className="h-7 w-7" />
                  </span>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#FF2E5B]">
                    Pedido Registrado
                  </p>
                  <h3 className="mt-2 font-extrabold text-3xl font-semibold text-[#18181B]">
                    Folio {confirmedOrder.folio}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
                    Tu pedido por{" "}
                    <strong className="text-[#18181B]">
                      {financialCalculatorService.formatMXN(
                        confirmedOrder.totalAmount
                      )}
                    </strong>{" "}
                    quedó reservado con estado <strong>Pendiente</strong>. Si no
                    se abrió WhatsApp automáticamente, haz clic en el siguiente
                    botón:
                  </p>

                  <a
                    href={confirmedOrder.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#059669] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#047857]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Enviar pedido por WhatsApp</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>

                  <Button
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={handleClose}
                  >
                    Seguir explorando Boutique Ámbar
                  </Button>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#FF2E5B] shadow-sm">
                    <ShoppingBag className="h-7 w-7" />
                  </span>
                  <h3 className="mt-5 font-extrabold text-2xl font-medium text-[#18181B]">
                    Tu carrito está vacío
                  </h3>
                  <p className="mt-2 max-w-xs text-sm text-[#52525B]">
                    Agrega tus prendas, joyería o fragancias favoritas para
                    generar tu pedido.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Lista de artículos */}
                  <ul className="space-y-3">
                    {items.map((item) => (
                      <li
                        key={item.product.id}
                        className="flex items-center gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-3.5"
                      >
                        <div className="h-18 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F8F9FA]">
                          <img
                            src={
                              item.product.image_url || "/images/cat-ropa.webp"
                            }
                            alt={item.product.name}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h4 className="truncate font-extrabold text-lg font-semibold text-[#18181B]">
                            {item.product.name}
                          </h4>
                          <p className="text-xs text-[#52525B]">
                            {financialCalculatorService.formatMXN(
                              Number(item.product.sale_price)
                            )}{" "}
                            c/u
                          </p>

                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Disminuir cantidad"
                              onClick={() =>
                                updateQuantity(
                                  item.product.id,
                                  item.quantity - 1
                                )
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] text-[#18181B] hover:border-[#FF2E5B]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-semibold text-[#18181B]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Aumentar cantidad"
                              disabled={item.quantity >= item.product.stock}
                              onClick={() =>
                                updateQuantity(
                                  item.product.id,
                                  item.quantity + 1
                                )
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] text-[#18181B] hover:border-[#FF2E5B] disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <span className="text-sm font-semibold text-[#18181B]">
                            {financialCalculatorService.formatMXN(
                              Number(item.product.sale_price) * item.quantity
                            )}
                          </span>
                          <button
                            type="button"
                            aria-label="Quitar artículo"
                            onClick={() => removeItem(item.product.id)}
                            className="text-[#52525B] transition-colors hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Resumen de subtotal */}
                  <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4">
                    <div className="flex items-center justify-between text-sm text-[#52525B]">
                      <span>Subtotal</span>
                      <span>
                        {financialCalculatorService.formatMXN(subtotal)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-sm text-[#52525B]">
                      <span>Envío</span>
                      <span>
                        {customer.shippingMethod === "punto_de_venta"
                          ? "$0.00 MXN (Punto de venta)"
                          : "A coordinar por WhatsApp"}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#E4E4E7] pt-3 text-base font-semibold text-[#18181B]">
                      <span>Total estimado</span>
                      <span>
                        {financialCalculatorService.formatMXN(subtotal)}
                      </span>
                    </div>
                  </div>

                  {/* Formulario obligatorio del cliente */}
                  <form
                    id="checkout-form"
                    onSubmit={handleSubmit}
                    className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-white p-5"
                  >
                    <h3 className="font-extrabold text-xl font-semibold text-[#18181B]">
                      Datos para confirmar tu pedido
                    </h3>

                    {submitError && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                        Nombre completo *
                      </label>
                      <input
                        type="text"
                        required
                        value={customer.fullName}
                        onChange={(event) =>
                          setCustomer((prev) => ({
                            ...prev,
                            fullName: event.target.value,
                          }))
                        }
                        placeholder="Ej. María Fernanda López"
                        className="w-full rounded-xl border border-[#E4E4E7] bg-[#FFFFFF]/60 px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:bg-white focus:outline-none"
                      />
                      {fieldErrors.fullName && (
                        <p className="mt-1 text-xs text-[#DC2626]">
                          {fieldErrors.fullName}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                          Correo electrónico *
                        </label>
                        <input
                          type="email"
                          required
                          value={customer.email}
                          onChange={(event) =>
                            setCustomer((prev) => ({
                              ...prev,
                              email: event.target.value,
                            }))
                          }
                          placeholder="correo@ejemplo.com"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#FFFFFF]/60 px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:bg-white focus:outline-none"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs text-[#DC2626]">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                          Teléfono / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          required
                          value={customer.phone}
                          onChange={(event) =>
                            setCustomer((prev) => ({
                              ...prev,
                              phone: event.target.value,
                            }))
                          }
                          placeholder="55 1234 5678"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#FFFFFF]/60 px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:bg-white focus:outline-none"
                        />
                        {fieldErrors.phone && (
                          <p className="mt-1 text-xs text-[#DC2626]">
                            {fieldErrors.phone}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Método de envío */}
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                        Método de envío *
                      </label>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {SHIPPING_METHODS.map((option) => {
                          const isSelected =
                            customer.shippingMethod === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() =>
                                setCustomer((prev) => ({
                                  ...prev,
                                  shippingMethod:
                                    option.value as ShippingMethod,
                                }))
                              }
                              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                                isSelected
                                  ? "border-[#FF2E5B] bg-[#FFF0F4]/50 ring-1 ring-[#FF2E5B]"
                                  : "border-[#E4E4E7] bg-white hover:border-[#FF2E5B]/60"
                              }`}
                            >
                              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181B]">
                                {option.value === "punto_de_venta" ? (
                                  <Store className="h-4 w-4 text-[#FF2E5B]" />
                                ) : (
                                  <Truck className="h-4 w-4 text-[#FF2E5B]" />
                                )}
                                <span>{option.label}</span>
                              </div>
                              <p className="mt-1 text-[11px] leading-snug text-[#52525B]">
                                {option.helperText}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Campos condicionales para envío a domicilio */}
                    {customer.shippingMethod === "domicilio" && (
                      <div className="space-y-3 rounded-xl border border-[#FF2E5B] bg-[#FFFFFF] p-4">
                        <div className="flex items-start gap-2 text-xs font-semibold text-[#E11D48]">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{STORE_COVERAGE_NOTICE}</span>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                            Municipio *
                          </label>
                          <select
                            value={customer.shippingZone ?? "Cuautitlán"}
                            onChange={(event) =>
                              setCustomer((prev) => ({
                                ...prev,
                                shippingZone: event.target
                                  .value as ShippingZone,
                              }))
                            }
                            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:outline-none"
                          >
                            {ALLOWED_SHIPPING_ZONES.map((zone) => (
                              <option key={zone} value={zone}>
                                {zone}
                              </option>
                            ))}
                          </select>
                          {fieldErrors.shippingZone && (
                            <p className="mt-1 text-xs text-[#DC2626]">
                              {fieldErrors.shippingZone}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                            Dirección completa *
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={customer.shippingAddress ?? ""}
                            onChange={(event) =>
                              setCustomer((prev) => ({
                                ...prev,
                                shippingAddress: event.target.value,
                              }))
                            }
                            placeholder="Calle, número exterior/interior, colonia y C.P."
                            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:outline-none"
                          />
                          {fieldErrors.shippingAddress && (
                            <p className="mt-1 text-xs text-[#DC2626]">
                              {fieldErrors.shippingAddress}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                            Referencias de entrega
                          </label>
                          <input
                            type="text"
                            value={customer.shippingReferences ?? ""}
                            onChange={(event) =>
                              setCustomer((prev) => ({
                                ...prev,
                                shippingReferences: event.target.value,
                              }))
                            }
                            placeholder="Color de fachada, entre calles, horario preferido..."
                            className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2 text-sm text-[#18181B] focus:border-[#FF2E5B] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Método de pago */}
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                        Método de pago *
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {PAYMENT_METHODS.map((payment) => {
                          const isSelected =
                            customer.paymentMethod === payment.value;
                          return (
                            <button
                              key={payment.value}
                              type="button"
                              onClick={() =>
                                setCustomer((prev) => ({
                                  ...prev,
                                  paymentMethod:
                                    payment.value as PaymentMethod,
                                }))
                              }
                              className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition-all ${
                                isSelected
                                  ? "border-[#FF2E5B] bg-[#FF2E5B] text-white"
                                  : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#FF2E5B]"
                              }`}
                            >
                              <CreditCard className="mb-1 h-3.5 w-3.5" />
                              <span>{payment.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      isLoading={isSubmitting}
                      className="w-full"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Confirmar y enviar por WhatsApp</span>
                    </Button>
                  </form>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
