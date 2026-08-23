import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import PropertyCard from '../components/PropertyCard';
import { WishlistContext } from '../context/WishlistContext';
import { AuthContext } from '../context/AuthContext';
import { Bookmark, BookmarkCheck, AlertCircle, Loader2 } from 'lucide-react';

export default function WishlistPage() {
  // The rows come from the context, which reads them from the account when
  // signed in. This page used to fetch /properties and filter it in the
  // browser — that quietly lost every saved listing past the first page once
  // the endpoint was paginated, and it showed "empty" whenever the API failed.
  const { savedProperties, wishlistIds, wishlistStatus, error, refreshWishlist } = useContext(WishlistContext);
  const { isAuthenticated } = useContext(AuthContext);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      <div className="flex items-center space-x-3 border-b border-slate-800 pb-6">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
          <BookmarkCheck className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-3xl font-black text-white">Your Saved Wishlist</h1>
          <p className="text-xs text-slate-400">
            Bookmarked properties saved for investment evaluation ({wishlistIds.length})
            {!isAuthenticated && wishlistIds.length > 0 && (
              <> &middot; <Link to="/login" className="text-blue-400 hover:text-blue-300 font-semibold">Sign in</Link> to keep these on your account</>
            )}
          </p>
        </div>
      </div>

      {wishlistStatus === 'loading' ? (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <Loader2 className="w-8 h-8 text-blue-400 mx-auto animate-spin" />
          <p className="text-xs text-slate-400">Loading your saved listings...</p>
        </div>
      ) : wishlistStatus === 'error' ? (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h3 className="text-lg font-bold text-white">Could Not Load Your Wishlist</h3>
          <p className="text-xs text-slate-400">{error || 'Something went wrong on our side.'}</p>
          <button
            type="button"
            onClick={refreshWishlist}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
          >
            Try Again
          </button>
        </div>
      ) : savedProperties.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {savedProperties.map(p => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <Bookmark className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">Your Wishlist is Empty</h3>
          <p className="text-xs text-slate-400">Click the bookmark icon on any property card to save it here!</p>
          <Link to="/properties" className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
            Browse Properties
          </Link>
        </div>
      )}

    </div>
  );
}
