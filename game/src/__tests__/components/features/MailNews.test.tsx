import { act, fireEvent, render, screen } from "@testing-library/react";

import MailTable from "@/components/features/Mail/MailTable";
import NewMail from "@/components/features/Mail/NewMail";
import CombatReport from "@/components/features/News/CombatReport";
import NewsTable from "@/components/features/News/NewsTable";

type Opts = Record<string, (...args: unknown[]) => unknown>;

const h = vi.hoisted(() => {
  const cached = () => {
    let data: unknown;
    return {
      cancel: vi.fn().mockResolvedValue(undefined),
      getData: vi.fn(() => data),
      setData: vi.fn((_input: unknown, updater: (old: unknown) => unknown) => {
        data = updater(data);
      }),
      invalidate: vi.fn().mockResolvedValue(undefined),
      seed: (value: unknown) => {
        data = value;
      },
      current: () => data,
    };
  };
  const state = {
    cached,
    opts: {} as Record<string, Opts>,
    mutate: vi.fn(),
    pending: false,
    ctx: {
      paMail: {
        getAllMailByNick: cached(),
        getUnseenMailByUserId: cached(),
        getSentMailByNick: cached(),
      },
      paNews: { getAllNewsByUserId: cached() },
    },
    toast: vi.fn(),
    mutation: (key: string) => ({
      useMutation: (opts: Record<string, (...args: unknown[]) => unknown>) => {
        state.opts[key] = opts;
        return { mutate: state.mutate, isPending: state.pending };
      },
    }),
  };
  return state;
});

vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => h.ctx,
    paMail: {
      deleteEmail: h.mutation("deleteEmail"),
      sendMail: h.mutation("sendMail"),
    },
    paNews: { deleteSingleNews: h.mutation("deleteSingleNews") },
  },
}));

vi.mock("@/components/ui", () => ({
  Button: ({ children, ...props }: React.ComponentProps<"button">) => (
    <button {...props}>{children}</button>
  ),
  ToastComponent: (...args: unknown[]) => h.toast(...args),
}));

const mailRow = (id: number) => ({
  id,
  header: `Mail ${id}`,
  news: `Body ${id}`,
  time: 1_700_000_000,
  seen: 1,
  sentTo: 1,
  sentFrom: 2,
  fromNick: "Sender",
});

beforeEach(() => {
  vi.clearAllMocks();
  h.pending = false;
});

describe("MailTable", () => {
  it("shows an empty message without mail", () => {
    render(<MailTable mail={[]} nick="me" />);
    expect(screen.getByText("No email to display")).toBeInTheDocument();
  });

  it("renders mail with sender and deletes a row", () => {
    render(<MailTable mail={[mailRow(1)] as never} nick="me" />);
    expect(screen.getByText("From Sender")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: 'Delete "Mail 1"' }));
    expect(h.mutate).toHaveBeenCalledWith({ id: 1 });
  });

  it("removes the mail optimistically and rolls back on error", async () => {
    render(<MailTable mail={[mailRow(1)] as never} nick="me" />);
    const all = h.ctx.paMail.getAllMailByNick;
    const unseen = h.ctx.paMail.getUnseenMailByUserId;
    all.seed({ mail: [{ id: 1 }, { id: 2 }] });
    unseen.seed({ email: [{ id: 1 }, { id: 3 }] });

    const o = h.opts.deleteEmail!;
    const context = (await o.onMutate!({ id: 1 })) as { rollback: () => void };
    expect(all.current()).toEqual({ mail: [{ id: 2 }] });
    expect(unseen.current()).toEqual({ email: [{ id: 3 }] });

    o.onError!(new Error("x"), { id: 1 }, context);
    expect(all.current()).toEqual({ mail: [{ id: 1 }, { id: 2 }] });
    expect(unseen.current()).toEqual({ email: [{ id: 1 }, { id: 3 }] });
    expect(h.toast).toHaveBeenCalledWith({
      message: "Failed to delete",
      type: "error",
    });

    o.onSuccess!();
    expect(h.toast).toHaveBeenCalledWith({
      message: "Mail deleted",
      type: "success",
    });
    await o.onSettled!();
    expect(all.invalidate).toHaveBeenCalled();
    expect(unseen.invalidate).toHaveBeenCalled();
  });
});

describe("NewMail", () => {
  it("sends the typed mail to the recipient", () => {
    render(<NewMail recipient="Rival" />);
    expect(screen.getByLabelText("To")).toHaveValue("Rival");
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Hello" },
    });
    fireEvent.change(screen.getByLabelText("Content"), {
      target: { value: "World" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(h.mutate).toHaveBeenCalledWith({
      nick: "Rival",
      news: "World",
      header: "Hello",
    });
  });

  it("toasts and refreshes mail on success, toasts on error", async () => {
    render(<NewMail recipient="Rival" />);
    const o = h.opts.sendMail!;
    const title = screen.getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Hello" } });
    fireEvent.change(screen.getByLabelText("Content"), {
      target: { value: "World" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    // A failed mail stays in the form
    o.onError!();
    expect(title).toHaveValue("Hello");
    expect(screen.getByLabelText("Content")).toHaveValue("World");
    await act(async () => {
      await o.onSuccess!();
    });
    expect(h.toast).toHaveBeenCalledWith({
      message: "Mail sent!",
      type: "success",
    });
    expect(h.ctx.paMail.getAllMailByNick.invalidate).toHaveBeenCalled();
    expect(h.ctx.paMail.getSentMailByNick.invalidate).toHaveBeenCalled();
    expect(title).toHaveValue("");
    expect(h.toast).toHaveBeenCalledWith({
      message: "Error ...",
      type: "error",
    });
  });

  it("disables Send while sending", () => {
    h.pending = true;
    render(<NewMail recipient="Rival" />);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });
});

describe("NewsTable", () => {
  const news = [
    {
      id: 1,
      header: "Combat report",
      news: "boom",
      time: 1,
      sentTo: 1,
      seen: "0",
    },
    { id: 2, header: "General", news: "hi", time: 2, sentTo: 1, seen: "0" },
  ];

  it("shows an empty message when only combat reports exist", () => {
    render(
      <NewsTable news={[news[0]!] as never} isDeletingAll={false} nick="me" />,
    );
    expect(screen.getByText("No general news to display")).toBeInTheDocument();
  });

  it("hides combat reports and deletes general news", () => {
    render(<NewsTable news={news as never} isDeletingAll={false} nick="me" />);
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: 'Delete "General"' }));
    expect(h.mutate).toHaveBeenCalledWith({ id: 2 });
  });

  it("disables delete while deleting all", () => {
    render(<NewsTable news={news as never} isDeletingAll nick="me" />);
    expect(
      screen.getByRole("button", { name: 'Delete "General"' }),
    ).toBeDisabled();
  });

  it("removes the news optimistically and settles", async () => {
    render(<NewsTable news={news as never} isDeletingAll={false} nick="me" />);
    const cache = h.ctx.paNews.getAllNewsByUserId;
    cache.seed({ news: [{ id: 1 }, { id: 2 }] });
    const o = h.opts.deleteSingleNews!;
    const context = (await o.onMutate!({ id: 2 })) as { rollback: () => void };
    expect(cache.current()).toEqual({ news: [{ id: 1 }] });
    o.onError!(new Error("x"), { id: 2 }, context);
    expect(cache.current()).toEqual({ news: [{ id: 1 }, { id: 2 }] });
    await o.onSettled!();
    expect(cache.invalidate).toHaveBeenCalled();
  });
});

describe("CombatReport", () => {
  it("renders every section and row", () => {
    render(
      <CombatReport
        title="Battle"
        time="12:00"
        defenders={{ Wraiths: { total: 10, lost: "3" } }}
        attackers={{ Cobras: { total: 5, lost: "1" } }}
        yours={{ Scorpions: 4 }}
        land={{ Metal: "2" }}
      />,
    );
    for (const text of [
      "Battle",
      "12:00",
      "Defenders",
      "Attackers",
      "Yours",
      "Land captures",
      "Wraiths",
      "Cobras",
      "Scorpions",
      "Metal",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});
