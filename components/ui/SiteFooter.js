import Link from 'next/link'

export default function SiteFooter() {
  return (
    <footer className="border-t border-gray-200 bg-white mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-gray-500">
          <p>© {new Date().getFullYear()} At The Roc. All rights reserved.</p>
          <p className="italic text-gray-400">Meet at the rock.</p>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
            <Link href="/browse"  className="hover:text-gray-900 transition-colors">Browse Events</Link>
            <Link href="/how-to"  className="hover:text-gray-900 transition-colors">How It Works</Link>
            <Link href="/contact" className="hover:text-gray-900 transition-colors">Contact</Link>
            <Link href="/privacy" className="hover:text-gray-900 transition-colors">Privacy</Link>
            <Link href="/terms"   className="hover:text-gray-900 transition-colors">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
