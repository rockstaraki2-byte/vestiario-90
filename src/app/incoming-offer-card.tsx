import { formatEur } from "@/game-engine/market";
import styles from "./incoming-offer-card.module.css";

export type IncomingOfferSource = "domestic" | "international";

type Props = {
  sourceLabel: string;
  buyerName: string;
  playerName: string;
  feeEur: number;
  message: string;
  status: string;
  onRespond?: (accept: boolean) => void;
  onOpenBoard?: () => void;
  onDismiss?: () => void;
};

export default function IncomingOfferCard({
  sourceLabel,
  buyerName,
  playerName,
  feeEur,
  message,
  status,
  onRespond,
  onOpenBoard,
  onDismiss,
}: Props) {
  return (
    <article className={`${styles.card} ${onOpenBoard ? styles.banner : ""}`} data-status={status}>
      <div className={styles.heading}>
        <span>{sourceLabel}</span>
        <div className={styles.headingActions}>
          <em>{status}</em>
          {onDismiss && <button className={styles.dismiss} onClick={onDismiss} aria-label="Dispensar aviso da proposta" title="Dispensar aviso">×</button>}
        </div>
      </div>
      <h3>{buyerName} → {playerName}</h3>
      <strong>{formatEur(feeEur)}</strong>
      <p>{message}</p>
      {status === "Pendente" && onRespond && (
        <div className={styles.actions}>
          <button className={styles.accept} onClick={() => onRespond(true)}>ACEITAR</button>
          <button className={styles.reject} onClick={() => onRespond(false)}>RECUSAR</button>
          {onOpenBoard && <button className={styles.openBoard} onClick={onOpenBoard}>DIRETORIA</button>}
        </div>
      )}
    </article>
  );
}
