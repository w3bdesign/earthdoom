import { useState } from "react";

import { Button } from "@/components/ui";
import Field, { hintId, INPUT_CLASS } from "@/components/ui/Field";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";

import type { PaUsers, PaTag } from "@/generated/prisma/browser";
import type { FC, FormEvent, InputHTMLAttributes } from "react";

import { api } from "@/utils/api";
import { ToastComponent } from "@/components/ui/notifications/ToastComponent";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

/** Alliance as listed by the server: the password is never sent */
type AllianceTag = Pick<PaTag, "id" | "tag" | "leader">;

interface IAllianceProps {
  paPlayer: PaUsers;
  paTag: AllianceTag[];
}

const showSuccess = (message: string) => {
  ToastComponent({ message, type: "success" });
};

const showError = (message: string) => {
  ToastComponent({ message, type: "error" });
};

/** Leads the alliance they are in: one they left still lists them as leader */
const leadsOwnAlliance = (paTag: AllianceTag[], { nick, tag }: PaUsers) =>
  paTag.some((alliance) => alliance.leader === nick && alliance.tag === tag);

/**
 * Renders a form for creating, joining, and leaving an alliance.
 * @param {Object} props - The component props.
 * @param {PaUsers} props.paPlayer - The player object.
 * @param {AllianceTag[]} props.paTag - The alliances (without passwords).
 * @returns {JSX.Element} - The rendered component.
 */
const Alliance: FC<IAllianceProps> = ({ paPlayer, paTag }) => {
  const ctx = api.useUtils();

  const isLeader = leadsOwnAlliance(paTag, paPlayer);
  // Only stored hashed, so the plaintext is shown once: right after it is made
  const [alliancePassword, setAlliancePassword] = useState<string | null>(null);
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  const invalidateAndRefetch = async () => {
    await ctx.paTag.getAll.invalidate();
    await ctx.paUsers.getPlayerByNick.invalidate();
  };

  const { mutate: createAlliance, isPending: isCreateAllianceLoading } =
    api.paTag.createAlliance.useMutation({
      onSuccess: async (created) => {
        setAlliancePassword(created.password);
        showSuccess("Alliance created");
        await invalidateAndRefetch();
      },
      onError: (error) => {
        if (error.data?.code === "CONFLICT") {
          showError("Alliance already exists");
        } else {
          showError("Database error");
        }
      },
    });

  const { mutate: resetPassword, isPending: isResetPasswordLoading } =
    api.paTag.resetPassword.useMutation({
      onSuccess: ({ password }) => {
        setAlliancePassword(password);
        showSuccess("New password created");
      },
      onError: () => {
        showError("Could not create a new password");
      },
    });

  const { mutate: joinAlliance, isPending: isJoinAllianceLoading } =
    api.paTag.joinAlliance.useMutation({
      onSuccess: async (result: string) => {
        if (result === "Wrong password") {
          showError(result);
          return;
        }
        showSuccess("Alliance joined");
        await invalidateAndRefetch();
      },
      onError: (error) => {
        showError(
          error.data?.code === "NOT_FOUND" ? error.message : "Database error",
        );
      },
    });

  const { mutate: leaveAlliance, isPending: isLeaveAllianceLoading } =
    api.paTag.leaveAlliance.useMutation({
      onSuccess: async () => {
        setAlliancePassword(null);
        showSuccess("Alliance left");
        await ctx.paUsers.getPlayerByNick.invalidate();
      },
      onError: () => {
        showError("Database error");
      },
    });

  const isAnyMutationLoading =
    isCreateAllianceLoading ||
    isLeaveAllianceLoading ||
    isJoinAllianceLoading ||
    isResetPasswordLoading;

  return (
    <div className="flex flex-col gap-4 [&>div:first-child]:mb-2">
      <AllianceHeader
        paPlayer={paPlayer}
        isLeader={isLeader}
        alliancePassword={alliancePassword}
        onResetPassword={() => resetPassword()}
        disabled={isAnyMutationLoading}
      />
      {paPlayer.tag && (
        <Panel title="Membership">
          <p className="text-sm text-muted">
            Leave {paPlayer.tag} to create or join another alliance.
          </p>
          <Button
            variant="danger"
            extraClasses="mt-3"
            disabled={isAnyMutationLoading}
            onClick={() => setConfirmingLeave(true)}
          >
            Leave alliance
          </Button>
        </Panel>
      )}
      {!paPlayer.tag && (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Create alliance">
            <AllianceForm
              label="Alliance tag"
              id="alliance-create-alliance"
              hint="Letters only. You become the leader and get a password to share."
              name="tagName"
              constraints={{
                maxLength: 20,
                pattern: "[A-Za-z]+",
                title: "Please enter letters only",
              }}
              buttonText="Create"
              disabled={isAnyMutationLoading}
              onSubmit={(tagName) => createAlliance({ tagName })}
            />
          </Panel>
          <Panel title="Join alliance">
            <AllianceForm
              label="Alliance password"
              id="alliance-join-alliance"
              hint="Ask the alliance leader for the password."
              name="tagPassword"
              constraints={{ maxLength: 100 }}
              buttonText="Join"
              disabled={isAnyMutationLoading}
              onSubmit={(tagPassword) => joinAlliance({ tagPassword })}
            />
          </Panel>
        </div>
      )}
      {confirmingLeave && (
        <ConfirmDialog
          title="Leave alliance?"
          message={`You need the password to join ${paPlayer.tag} again.`}
          confirmText="Leave"
          onConfirm={() => leaveAlliance()}
          onClose={() => setConfirmingLeave(false)}
        />
      )}
    </div>
  );
};

/** Displays the alliance header with role and password info */
const AllianceHeader: FC<{
  paPlayer: PaUsers;
  isLeader: boolean;
  alliancePassword: string | null;
  onResetPassword: () => void;
  disabled: boolean;
}> = ({ paPlayer, isLeader, alliancePassword, onResetPassword, disabled }) => (
  <>
    <PageHeader
      title="Alliance"
      description={
        paPlayer.tag
          ? `You are ${isLeader ? "the leader" : "a member"} of ${paPlayer.tag}.`
          : "You are not in an alliance. Create one or join with a password."
      }
    />
    {isLeader && paPlayer.tag && (
      <Panel title="Password">
        {alliancePassword ? (
          <>
            <p className="font-mono text-sm break-all text-ink">
              {alliancePassword}
            </p>
            <p className="mt-2 text-xs text-muted">
              Share it with players you want in {paPlayer.tag}. It is only shown
              now, so copy it.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            The password is stored securely and can not be shown again. Create a
            new one to share; the old password stops working.
          </p>
        )}
        <Button
          extraClasses="mt-3"
          disabled={disabled}
          onClick={onResetPassword}
        >
          Create new password
        </Button>
      </Panel>
    )}
  </>
);

interface AllianceFormProps {
  label: string;
  id: string;
  name: string;
  hint: string;
  /** Limits of the value; the server checks them too */
  constraints: Pick<
    InputHTMLAttributes<HTMLInputElement>,
    "maxLength" | "pattern" | "title"
  >;
  buttonText: string;
  disabled: boolean;
  onSubmit: (value: string) => void;
}

/** A form with one required text field and its submit button */
const AllianceForm: FC<AllianceFormProps> = ({
  label,
  id,
  name,
  hint,
  constraints,
  buttonText,
  disabled,
  onSubmit,
}) => {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(String(new FormData(event.currentTarget).get(name)).trim());
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <Field label={label} htmlFor={id} hint={hint}>
        <input
          type="text"
          className={INPUT_CLASS}
          id={id}
          name={name}
          aria-describedby={hintId(id)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          {...constraints}
        />
      </Field>
      <div>
        <Button type="submit" disabled={disabled}>
          {buttonText}
        </Button>
      </div>
    </form>
  );
};

export default Alliance;
