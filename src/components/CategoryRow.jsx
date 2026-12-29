import TaskCard from "./TaskCard";
import { useLabels } from "../i18n";

export default function CategoryRow({ title, tasks, user, viewerPos }) {
  const labels = useLabels();
  if (!tasks || tasks.length === 0) return null;

  return (
    <section style={styles.section}>
      <h2 style={styles.title}>{labels.category(title)}</h2>

      <div style={styles.row}>
        {tasks.map((task) => (
          <div key={task.id} style={styles.cardWrapper}>
            <TaskCard
              task={task}
              isOwn={user?.id && task.user_id === user.id}
              user={user}
              viewerPos={viewerPos}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

const styles = {
  section: {
    marginBottom: "2rem",
  },
  title: {
    fontSize: "1.4rem",
    fontWeight: "600",
    marginBottom: "0.75rem",
  },
  row: {
    display: "flex",
    overflowX: "auto",
    gap: "1rem",
    paddingBottom: "0.5rem",
    scrollbarWidth: "thin",
  },
  cardWrapper: {
    minWidth: "260px", // per avere l’effetto card in orizzontale
    flex: "0 0 auto",
  },
};
