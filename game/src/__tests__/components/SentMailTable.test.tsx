import React from "react";
import { render, screen } from "@testing-library/react";
import SentMailTable from "../../components/features/Mail/SentMailTable";

const sent = (overrides = {}) => ({
  id: 1,
  sentTo: 2,
  sentFrom: 1,
  time: 1700000000,
  news: "Hello there",
  seen: 0,
  header: "Greetings",
  toNick: "Rival",
  ...overrides,
});

describe("SentMailTable", () => {
  it("shows an empty state without sent mail", () => {
    render(<SentMailTable mail={[]} />);
    expect(screen.getByText("No sent mail")).toBeInTheDocument();
  });

  it("names the recipient of each mail", () => {
    render(<SentMailTable mail={[sent()]} />);
    expect(screen.getByText("Greetings")).toBeInTheDocument();
    expect(screen.getByText("To Rival")).toBeInTheDocument();
  });

  it("is read-only and never flags the sender's own mail as new", () => {
    render(<SentMailTable mail={[sent({ seen: 0 })]} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("New")).not.toBeInTheDocument();
  });
});
