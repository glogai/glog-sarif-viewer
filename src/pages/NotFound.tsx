const NotFound = () => (
  <main className="min-h-screen flex items-center justify-center bg-muted">
    <div className="text-center">
      <h1 className="text-4xl font-bold mb-4">404</h1>
      <p className="text-xl text-muted-foreground mb-4">This page does not exist.</p>
      <a href={import.meta.env.BASE_URL} className="text-primary underline hover:text-primary-hover">
        Open the SARIF Viewer
      </a>
    </div>
  </main>
);

export default NotFound;
