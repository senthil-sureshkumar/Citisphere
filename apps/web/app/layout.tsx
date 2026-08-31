import type { Metadata } from 'next';
import { Manrope } from 'next/font/google';
import './globals.css';

const manrope=Manrope({variable:'--font-manrope',subsets:['latin'],display:'swap'});
const origin=process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata:Metadata={
  metadataBase:new URL(origin),
  title:'CitiSphere — Workforce intelligence',
  description:'People intelligence for better decisions.',
  alternates:{canonical:'/'},
  openGraph:{title:'CitiSphere',description:'Workforce intelligence for better decisions',images:[{url:`${origin}/og.png`,width:1536,height:1024,alt:'CitiSphere workforce intelligence'}]},
  twitter:{card:'summary_large_image',title:'CitiSphere',description:'Workforce intelligence for better decisions',images:[`${origin}/og.png`]},
};

export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" data-theme="light" style={{colorScheme:'light'}}><body className={manrope.variable}>{children}</body></html>}
