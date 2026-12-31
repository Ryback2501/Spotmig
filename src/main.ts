import { APP_NAME } from './app-name.ts'

const heading = document.getElementById('app-name')
if (heading === null) {
  throw new Error('index.html has no element with id "app-name"')
}
heading.textContent = APP_NAME
