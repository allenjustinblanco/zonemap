import { Navigate } from 'react-router-dom'

/** Properties live on the Map. Old bookmarks keep working. */
export function PropertiesPage() {
  return <Navigate to="/zones?sites=1" replace />
}
