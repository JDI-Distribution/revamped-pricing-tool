import '@fontsource-variable/open-sans'
import DesignSystemProvider from "@/components/design-system/DesignSystemProvider";
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router-dom'
import { ProjectProvider } from '@/lib/ProjectContext'
import App from './App'
import {UnsavedChangesProvider} from '@/lib/UnsavedChanges'
import './globals.css'

const router=createHashRouter([{path:'*',element:<ProjectProvider><UnsavedChangesProvider><App/></UnsavedChangesProvider></ProjectProvider>}]);

createRoot(document.getElementById('root')!).render(
  <DesignSystemProvider><RouterProvider router={router}/></DesignSystemProvider>,
)