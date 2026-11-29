
import { act, cleanup, fireEvent, render, within } from "@testing-library/react-native";
import type { Meeting } from "@/model/entities/meeting";
import type { MeetingActions, MeetingState } from "@/viewmodel/useMeetingViewModel";
import type { ScheduleMeetingActions, ScheduleMeetingState } from "@/viewmodel/useScheduleMeetingViewModel";
import { MeetingCard } from "@/view/requests/meetingCard";
import ScheduleMeetingScreen, { ScheduleMeeting } from "@/view/requests/scheduleMeeting";

const mockOpenURL = jest.fn();
jest.mock("expo-linking", () => ({ openURL: (...args: unknown[]) => mockOpenURL(...args) }));
jest.mock("@/viewmodel/useMeetingViewModel", () => ({ useMeetingViewModel: jest.fn() }));
jest.mock("@/viewmodel/useScheduleMeetingViewModel", () => ({ useScheduleMeetingViewModel: jest.fn() }));
jest.mock("@/viewmodel/useAuthViewModel", () => ({ useAuthViewModel: jest.fn() }));
const mockLarguraWeb = { atual: 360 };
jest.mock("@/view/useIsWideWeb", () => ({
  useIsWideWeb: jest.fn(() => false),
  useHydratedWindowWidth: () => mockLarguraWeb.atual,
}));

import { useMeetingViewModel } from "@/viewmodel/useMeetingViewModel";
import { useScheduleMeetingViewModel } from "@/viewmodel/useScheduleMeetingViewModel";
import { useAuthViewModel } from "@/viewmodel/useAuthViewModel";
import { useIsWideWeb } from "@/view/useIsWideWeb";

// Desmonta cada árvore: um diálogo modal aberto esconderia as telas dos testes seguintes.
afterEach(async () => {
  await act(async () => cleanup());
});

const proximoSabado = new Date();
proximoSabado.setDate(proximoSabado.getDate() + ((6 - proximoSabado.getDay() + 7) % 7 || 7));
proximoSabado.setHours(15, 0, 0, 0);
const sabado15h = proximoSabado.toISOString();
const baseMeeting: Meeting = {
  id: "m1",
  requestId: "r1",
  pointName: "Praça da Bandeira (Centro)",
  scheduledAt: sabado15h,
  proposedBy: "dono",
  status: "proposed",
};

function mockMeeting(state: Partial<MeetingState>, actions: Partial<MeetingActions> = {}) {
  const full: MeetingActions = { reload: jest.fn(), confirm: jest.fn().mockResolvedValue(true), cancel: jest.fn().mockResolvedValue(true), ...actions };
  jest.mocked(useMeetingViewModel).mockReturnValue([
    { meeting: null, history: [], loading: false, error: null, busy: false, actionError: null, ...state },
    full,
  ]);
  return full;
}

async function renderCard(userId: string, onScheduleMeeting = jest.fn()) {
  let screen!: Awaited<ReturnType<typeof render>>;
  await act(async () => {
    screen = await render(
      <MeetingCard requestId="r1" sessionUserId={userId} counterpartName="Ana Paula" onScheduleMeeting={onScheduleMeeting} />,
    );
  });
  return screen;
}

describe("cartão do encontro com a entrega concluída (Spec 095)", () => {
  it("vira um resumo sem reagendar, cancelar, rota nem contagem regressiva", async () => {
    mockMeeting({ meeting: { ...baseMeeting, status: "confirmed" } });
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<MeetingCard requestId="r1" sessionUserId="leitora" counterpartName="Ana Paula" concluded />);
    });
    expect(screen.getByRole("header", { name: "Encontro realizado" })).toBeDefined();
    expect(screen.getByText(baseMeeting.pointName)).toBeDefined();
    expect(screen.getByText("Praça da Bandeira, Centro, Piripiri, PI")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reagendar" })).toBeNull();
    expect(screen.queryByText("Cancelar encontro")).toBeNull();
    expect(screen.queryByText("Como chegar")).toBeNull();
    expect(screen.queryByText(/chegue alguns minutos antes/)).toBeNull();
  });
});

describe("cartão do encontro (Spec 052, 06.05/06.11/06.12)", () => {
  it("sem convite, oferece Escolher local e horário", async () => {
    mockMeeting({ meeting: null });
    const onSchedule = jest.fn();
    const screen = await renderCard("dono", onSchedule);
    expect(screen.getByRole("header", { name: "Combine o encontro" })).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Escolher local e horário" })); });
    expect(onSchedule).toHaveBeenCalledTimes(1);
  });

  it("convite da outra pessoa: mostra quando e onde e permite confirmar", async () => {
    const actions = mockMeeting({ meeting: baseMeeting });
    const screen = await renderCard("leitora");
    expect(screen.getByRole("header", { name: "Convite para encontro" })).toBeDefined();
    expect(screen.getByText("Ana Paula sugeriu este encontro. Confirme se esse horário funciona ou sugira outro.")).toBeDefined();
    expect(screen.getByText(/^Sáb, \d{2}\/\d{2} · 15h$/)).toBeDefined();
    expect(screen.getByText("Praça da Bandeira, Centro, Piripiri, PI")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Confirmar encontro" })); });
    expect(actions.confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Sugerir horário" })).toBeDefined();
  });

  it("quem convidou aguarda e não vê confirmar (RN-05)", async () => {
    mockMeeting({ meeting: baseMeeting });
    const screen = await renderCard("dono");
    expect(screen.getByRole("header", { name: "Aguardando confirmação" })).toBeDefined();
    expect(screen.getByText("Ana Paula vai confirmar este horário ou sugerir outro. Você recebe um aviso quando responder.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Confirmar encontro" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reagendar" })).toBeDefined();
  });

  it("encontro combinado: reagendar e cancelar só depois de confirmar no diálogo (06.11)", async () => {
    const actions = mockMeeting({ meeting: { ...baseMeeting, status: "confirmed" } });
    const onSchedule = jest.fn();
    const screen = await renderCard("leitora", onSchedule);
    expect(screen.getByRole("header", { name: "Encontro combinado" })).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Reagendar" })); });
    expect(onSchedule).toHaveBeenCalledTimes(1);

    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar encontro" })); });
    expect(actions.cancel).not.toHaveBeenCalled();
    expect(screen.getByText("Ana Paula receberá um aviso. Vocês poderão combinar outro dia.")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Manter encontro" })); });
    expect(actions.cancel).not.toHaveBeenCalled();
    expect(screen.queryByText("Cancelar este encontro?")).toBeNull();

    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar encontro" })); });
    // Com o diálogo aberto, só a ação dele fica acessível (o fundo é modal).
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar encontro" })); });
    expect(actions.cancel).toHaveBeenCalledTimes(1);
  });

  it("mantém o diálogo de cancelamento aberto quando a falha impede o cancelamento", async () => {
    mockMeeting(
      { meeting: { ...baseMeeting, status: "confirmed" }, actionError: "Não foi possível atualizar o encontro. Tente novamente." },
      { cancel: jest.fn().mockResolvedValue(false) },
    );
    const screen = await renderCard("leitora");

    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar encontro" })); });
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar encontro" })); });

    expect(screen.getByText("Cancelar este encontro?")).toBeDefined();
  });

  it("cancelado: avisa e oferece novo convite (06.12); erros aparecem como alerta", async () => {
    mockMeeting({ meeting: { ...baseMeeting, status: "cancelled" }, actionError: "Muitas tentativas seguidas." });
    const screen = await renderCard("dono");
    expect(screen.getByRole("header", { name: "Encontro cancelado" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Combinar novo encontro" })).toBeDefined();
    expect(screen.getByRole("alert").props.children).toBe("Muitas tentativas seguidas.");
  });

  it("exibe tentativas anteriores no histórico quando houver múltiplos encontros (Spec 071)", async () => {
    const cancelado: Meeting = { ...baseMeeting, id: "m0", status: "cancelled" };
    mockMeeting({ meeting: baseMeeting, history: [baseMeeting, cancelado] });
    const screen = await renderCard("dono");
    expect(screen.getByText("Tentativas anteriores")).toBeDefined();
    expect(screen.getByText("Cancelado")).toBeDefined();
  });

  it("histórico após cancelamento distingue encontros confirmados, propostos e cancelados", async () => {
    const confirmado: Meeting = { ...baseMeeting, id: "m2", status: "confirmed" };
    const proposto: Meeting = { ...baseMeeting, id: "m3", status: "proposed" };
    const cancelado: Meeting = { ...baseMeeting, status: "cancelled" };
    mockMeeting({ meeting: cancelado, history: [cancelado, confirmado, proposto] });
    const screen = await renderCard("dono");
    expect(screen.getByText("Histórico de encontros")).toBeDefined();
    expect(screen.getByText("Confirmado")).toBeDefined();
    expect(screen.getByText("Proposto")).toBeDefined();
    expect(screen.getByText("Cancelado")).toBeDefined();
  });

  it("tentativas anteriores marcam encontros confirmados e propostos", async () => {
    const confirmado: Meeting = { ...baseMeeting, id: "m2", status: "confirmed" };
    const proposto: Meeting = { ...baseMeeting, id: "m3", status: "proposed" };
    mockMeeting({ meeting: { ...baseMeeting, status: "confirmed" }, history: [baseMeeting, confirmado, proposto] });
    const screen = await renderCard("dono");
    expect(screen.getByText("Tentativas anteriores")).toBeDefined();
    expect(screen.getAllByText("Confirmado").length).toBeGreaterThan(0);
    expect(screen.getByText("Proposto")).toBeDefined();
  });

  it("ponto fora da lista de Piripiri abre o mapa pelo nome do local", async () => {
    mockOpenURL.mockReset().mockResolvedValue(undefined);
    mockMeeting({ meeting: { ...baseMeeting, status: "confirmed", pointName: "Biblioteca do bairro" } });
    const screen = await renderCard("leitora");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Como chegar a Biblioteca do bairro" }));
    });
    expect(mockOpenURL).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent("Biblioteca do bairro, Piripiri")));
  });

  it("mostra quanto falta e abre o mapa do ponto escolhido (Spec 079)", async () => {
    mockOpenURL.mockReset().mockResolvedValue(undefined);
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    amanha.setHours(15, 0, 0, 0);
    mockMeeting({ meeting: { ...baseMeeting, status: "confirmed", scheduledAt: amanha.toISOString() } });
    const screen = await renderCard("leitora");
    expect(screen.getByText("Amanhã · chegue alguns minutos antes")).toBeDefined();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Como chegar a Praça da Bandeira (Centro)" }));
    });
    expect(mockOpenURL).toHaveBeenCalledWith(expect.stringContaining("maps.apple.com"));
  });

  it("avisa quando o horário do encontro já passou e quando o mapa falha (Spec 079)", async () => {
    mockOpenURL.mockReset().mockRejectedValue(new Error("sem app"));
    mockMeeting({ meeting: { ...baseMeeting, status: "confirmed", scheduledAt: "2020-01-01T15:00:00.000Z" } });
    const onMeetingChange = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(
        <MeetingCard requestId="r1" sessionUserId="leitora" counterpartName="Ana Paula" onMeetingChange={onMeetingChange} />,
      );
    });
    expect(screen.getByText("O horário combinado já passou")).toBeDefined();
    expect(onMeetingChange).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Como chegar a Praça da Bandeira (Centro)" }));
    });
    expect(screen.getByRole("alert").props.children).toBe("Não foi possível abrir o mapa. Tente novamente.");
  });

  it("carregando e erro de carga com nova tentativa", async () => {
    mockMeeting({ loading: true });
    expect((await renderCard("dono")).getByText("Carregando o encontro…")).toBeDefined();
    const actions = mockMeeting({ error: "Você não participa desta negociação." });
    const screen = await renderCard("dono");
    expect(screen.getByRole("alert").props.children).toBe("Você não participa desta negociação.");
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Tentar novamente" })); });
    expect(actions.reload).toHaveBeenCalledTimes(1);
  });
});

const dias = [new Date(2026, 9, 23), new Date(2026, 9, 24)];

function mockSchedule(state: Partial<ScheduleMeetingState>, submit = jest.fn().mockResolvedValue(true)) {
  const actions: ScheduleMeetingActions = { reload: jest.fn(), selectPoint: jest.fn(), selectDay: jest.fn(), selectHour: jest.fn(), submit };
  jest.mocked(useScheduleMeetingViewModel).mockReturnValue([
    {
      mode: "propose", loading: false, loadError: null, pointName: null, dayIndex: null, hour: null,
      dayOptions: dias, timeSlots: [9, 10, 15, 17], isPointOpenOnDay: true, submitting: false, error: null, ...state,
    },
    actions,
  ]);
  return actions;
}

describe("combinar e reagendar encontro (Spec 052, 06.04/06.13)", () => {
  it("06.04: escolhas de opção única e Enviar convite", async () => {
    const actions = mockSchedule({ pointName: "Praça da Bandeira (Centro)", dayIndex: 1, hour: 15 });
    const onSent = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => { screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="dono" onSent={onSent} />); });

    expect(screen.getByRole("header", { name: "Combinar encontro" })).toBeDefined();
    const dia = within(screen.getByLabelText("Dia do encontro"));
    expect(dia.getByRole("radio", { name: "Dia sábado, 24/10" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(dia.getByText("Sex, 23/10")).toBeDefined();
    expect(screen.getByRole("radio", { name: "Horário 15h" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: /^Local Praça da Bandeira/ }).props.accessibilityState).toMatchObject({ checked: true });

    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: /^Local Praça de Eventos/ })); });
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Dia sexta-feira, 23/10" })); });
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Horário 9h" })); });
    expect(actions.selectPoint).toHaveBeenCalledWith("Praça de Eventos");
    expect(actions.selectDay).toHaveBeenCalledWith(0);
    expect(actions.selectHour).toHaveBeenCalledWith(9);

    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Enviar convite" })); });
    expect(actions.submit).toHaveBeenCalledTimes(1);
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it("06.13: reagendar com manchete, Enviar nova sugestão e Cancelar", async () => {
    mockSchedule({ mode: "reschedule", error: "Escolha um dos horários sugeridos." }, jest.fn().mockResolvedValue(false));
    const onBack = jest.fn();
    const onSent = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => { screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="leitora" onBack={onBack} onSent={onSent} />); });
    expect(screen.getByRole("header", { name: "Reagendar encontro" })).toBeDefined();
    expect(screen.getByRole("header", { name: "Encontre um novo horário." })).toBeDefined();
    expect(screen.getByRole("alert").props.children).toBe("Escolha um dos horários sugeridos.");
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Enviar nova sugestão" })); });
    expect(onSent).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Cancelar" })); });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("carregando, erro de carga e exigência de sessão", async () => {
    mockSchedule({ loading: true });
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => { screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="dono" />); });
    expect(screen.getByLabelText("Carregando o encontro")).toBeDefined();

    const retryActions = mockSchedule({ loadError: "Você não participa desta negociação." });
    await act(async () => { screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="intrusa" />); });
    expect(screen.getByText("Você não participa desta negociação.")).toBeDefined();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Tentar novamente" })); });
    expect(retryActions.reload).toHaveBeenCalledTimes(1);

    jest.mocked(useAuthViewModel).mockReturnValue([
      { user: null, loading: false, error: null },
      { signIn: jest.fn(), signUp: jest.fn(), signOut: jest.fn(), requestPasswordReset: jest.fn() },
    ] as never);
    const onRequireSignIn = jest.fn();
    await act(async () => { await render(<ScheduleMeetingScreen requestId="r1" onRequireSignIn={onRequireSignIn} />); });
    expect(onRequireSignIn).toHaveBeenCalledTimes(1);
  });

  it("renderiza layout de duas colunas na web larga (Spec 114)", async () => {
    jest.mocked(useIsWideWeb).mockReturnValue(true);
    mockLarguraWeb.atual = 1280;
    try {
      mockSchedule({ pointName: "Praça da Bandeira (Centro)", dayIndex: 1, hour: 15 });
      let screen!: Awaited<ReturnType<typeof render>>;
      await act(async () => {
        screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="dono" />);
      });
      expect(screen.getByText(/Pontos de Encontro em Piripiri/i)).toBeDefined();
      expect(screen.getByRole("button", { name: "Enviar convite" })).toBeDefined();
    } finally {
      jest.mocked(useIsWideWeb).mockReturnValue(false);
      mockLarguraWeb.atual = 360;
    }
  });

  it("desabilita botão de envio quando o formulário estiver incompleto (Spec 114)", async () => {
    mockSchedule({ pointName: null, dayIndex: null, hour: null });
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="dono" />);
    });
    const btn = screen.getByRole("button", { name: "Enviar convite" });
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("exibe aviso quando o local não abre no dia selecionado (Spec 114)", async () => {
    mockSchedule({ pointName: "Museu de Piripiri", dayIndex: 1, hour: null, isPointOpenOnDay: false });
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<ScheduleMeeting requestId="r1" sessionUserId="dono" />);
    });
    expect(screen.getByText(/O Campus IFPI e o Museu funcionam exclusivamente em dias úteis/i)).toBeDefined();
    expect(screen.getByText(/O local selecionado não abre aos finais de semana/i)).toBeDefined();
    expect(screen.getAllByText("Seg–Sex").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Diário").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Sáb, 24/10 (fechado)")).toBeDefined();
  });
});
