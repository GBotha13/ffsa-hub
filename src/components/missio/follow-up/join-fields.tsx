/** v1: display-only. Pastors do not edit these fields, and follow-up writes never send them. */
import { joinFieldFacts, type JoinFieldSource } from "@/lib/missio/connect-join-fields";
import styles from "./follow-up.module.css";

export function JoinFieldsList({
  person,
  compact = false,
}: {
  person: JoinFieldSource;
  compact?: boolean;
}) {
  const facts = joinFieldFacts(person);
  if (facts.length === 0) return null;
  return (
    <dl className={compact ? styles.facts : styles.sheetFacts} data-testid="follow-up-join-fields">
      {facts.map((fact) => (
        <div key={fact.key} className={styles.fact}>
          <dt className={styles.factLabel}>{fact.label}</dt>
          <dd className={styles.factValue}>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
