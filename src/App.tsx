import styles from './App.module.css'

/**
 * Shell do Sprint S0: identidade + estado honesto do projeto.
 * A tela de câmera (S1) substitui este conteúdo quando aprovada.
 */
export default function App() {
  return (
    <main className={styles.shell}>
      <header className={styles.brand}>
        <h1 className={styles.wordmark}>Rotroscop-Art</h1>
        <p className={styles.tagline}>ROToSCOPIA AO VIVO</p>
        <p className={styles.subtitle}>para artistas visuais</p>
      </header>

      <section className={styles.status} aria-live="polite">
        <h2 className={styles.statusTitle}>Sprint S0 concluído</h2>
        <p>
          Estrutura, contratos tipados, testes de cálculo e identidade prontos.
        </p>
        <p className={styles.note}>
          O pipeline WebGL2 de rotoscopia (S1) começa após sua aprovação.
        </p>
      </section>

      <footer className={styles.footer}>
        <span className={styles.dot} aria-hidden="true" />
        <span>100% local · sem backend · sem CDN</span>
      </footer>
    </main>
  )
}
