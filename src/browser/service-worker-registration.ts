type ServiceWorkers = Pick<ServiceWorkerContainer, 'register'>

export async function registerServiceWorker(serviceWorkers: ServiceWorkers): Promise<void> {
  try {
    await serviceWorkers.register('./service-worker.js')
  } catch (error) {
    console.warn('The app will not open without a connection:', error)
  }
}
