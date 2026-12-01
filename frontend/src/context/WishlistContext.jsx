import React, { createContext, useState, useEffect, useContext, useCallback, useRef } from 'react';
import { AuthContext } from './AuthContext';
import api from '../services/api';

export const WishlistContext = createContext();

/**
 * Saved listings, stored on the account once there is one.
 *
 * This used to live entirely in localStorage, which meant a wishlist was lost
 * by signing in on a phone, clearing site data, or switching browser — and it
 * was visible to the next person to use that browser, whoever they were.
 *
 * Two modes, one shape for consumers:
 *   signed out  localStorage, so a visitor can save before creating an account
 *   signed in   Postgres via /properties/wishlist, the source of truth
 *
 * The handover happens once, on sign-in: whatever was saved as a guest is
 * merged into the account (additively — a listing saved on another device is
 * never removed) and the local copy is dropped.
 */

const STORAGE_KEY = 'wishlist_ids';
// A guest list is resolved with one request per listing, so it is bounded. Well
// past what anyone shortlists before signing up.
const MAX_GUEST_IDS = 50;

function readLocalIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string').slice(0, MAX_GUEST_IDS) : [];
  } catch {
    return [];
  }
}

export const WishlistProvider = ({ children }) => {
  const { status } = useContext(AuthContext);

  const [wishlistIds, setWishlistIds] = useState(readLocalIds);
  const [savedProperties, setSavedProperties] = useState([]);
  // idle | loading | ready | error — so the page can say "we could not load
  // your wishlist" instead of showing the empty state, which reads as "you
  // saved nothing" and is the wrong thing to tell someone who saved twelve.
  const [wishlistStatus, setWishlistStatus] = useState('idle');
  const [error, setError] = useState('');

  // Sign-in hands the guest list over exactly once. Without this latch a
  // re-render, or a refresh of the session, would re-merge ids the user has
  // since deliberately removed.
  const mergedRef = useRef(false);

  const loadFromServer = useCallback(async (merge) => {
    setWishlistStatus('loading');
    setError('');
    try {
      const local = merge ? readLocalIds() : [];
      const res = local.length
        ? await api.post('/properties/wishlist/merge', { propertyIds: local })
        : await api.get('/properties/wishlist');

      // Cleared only after the server has accepted the ids, so a failed merge
      // does not silently discard the guest's list.
      if (local.length) localStorage.removeItem(STORAGE_KEY);

      setWishlistIds(res.data.ids || []);
      // The merge response carries ids only; the rows follow on the next read.
      if (res.data.wishlist) {
        setSavedProperties(res.data.wishlist);
        setWishlistStatus('ready');
      } else {
        const rows = await api.get('/properties/wishlist');
        setSavedProperties(rows.data.wishlist || []);
        setWishlistIds(rows.data.ids || []);
        setWishlistStatus('ready');
      }
    } catch {
      setWishlistStatus('error');
      setError('Could not load your saved listings.');
    }
  }, []);

  // Resolve a guest's ids into rows. One request each, and a 404 simply drops
  // the id: a listing saved months ago may have been sold or rejected since.
  const loadLocal = useCallback(async (ids) => {
    if (!ids.length) {
      setSavedProperties([]);
      setWishlistStatus('ready');
      return;
    }
    setWishlistStatus('loading');
    setError('');
    const results = await Promise.all(
      ids.map((id) => api.get(`/properties/${id}`).then((r) => r.data?.property ?? r.data).catch(() => null))
    );
    setSavedProperties(results.filter(Boolean));
    setWishlistStatus('ready');
  }, []);

  useEffect(() => {
    if (status === 'loading') return;   // wait for /auth/me, or both modes run

    if (status === 'authenticated') {
      const merge = !mergedRef.current;
      mergedRef.current = true;
      loadFromServer(merge);
      return;
    }

    // Signed out. Start from the guest list — and if this is a logout, that
    // list is empty, so one account's saved listings are not left on screen
    // for whoever uses this browser next.
    mergedRef.current = false;
    const ids = readLocalIds();
    setWishlistIds(ids);
    loadLocal(ids);
  }, [status, loadFromServer, loadLocal]);

  // Guest ids are persisted; a signed-in user's live on the server.
  useEffect(() => {
    if (status !== 'anonymous') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(wishlistIds));
  }, [wishlistIds, status]);

  const toggleWishlist = useCallback(async (propertyId) => {
    if (!propertyId) return;
    const wasSaved = wishlistIds.includes(propertyId);

    // Optimistic: the heart fills immediately. Rolled back below if the write
    // fails, so the icon never claims something the server did not store.
    setWishlistIds((prev) => (wasSaved ? prev.filter((id) => id !== propertyId) : [...prev, propertyId]));
    if (wasSaved) setSavedProperties((prev) => prev.filter((p) => p.id !== propertyId));

    if (status !== 'authenticated') {
      if (!wasSaved && wishlistIds.length >= MAX_GUEST_IDS) {
        setWishlistIds((prev) => prev.filter((id) => id !== propertyId));
        setError(`Sign in to save more than ${MAX_GUEST_IDS} listings.`);
        return;
      }
      setError('');
      if (!wasSaved) {
        try {
          const res = await api.get(`/properties/${propertyId}`);
          const prop = res.data?.property ?? res.data;
          if (prop?.id) setSavedProperties((prev) => [...prev, prop]);
        } catch { /* the id is stored; the row is filled in on next load */ }
      }
      return;
    }

    setError('');
    try {
      const res = await api.post('/properties/wishlist/toggle', { propertyId });
      // Trust the server's answer over the guess, in case the two disagree.
      setWishlistIds((prev) => {
        const without = prev.filter((id) => id !== propertyId);
        return res.data.saved ? [...without, propertyId] : without;
      });
      if (res.data.saved) {
        try {
          const row = await api.get(`/properties/${propertyId}`);
          const prop = row.data?.property ?? row.data;
          if (prop?.id) {
            setSavedProperties((prev) => [...prev.filter((p) => p.id !== propertyId), prop]);
          }
        } catch { /* id is saved; the row appears on the next wishlist load */ }
      }
    } catch (err) {
      setWishlistIds((prev) => (wasSaved ? [...prev, propertyId] : prev.filter((id) => id !== propertyId)));
      setError(err.response?.data?.message || 'Could not save that listing. Please try again.');
    }
  }, [status, wishlistIds]);

  const isSaved = useCallback((propertyId) => wishlistIds.includes(propertyId), [wishlistIds]);

  return (
    <WishlistContext.Provider value={{
      wishlistIds, savedProperties, wishlistStatus, error,
      toggleWishlist, isSaved,
      refreshWishlist: () => (status === 'authenticated' ? loadFromServer(false) : loadLocal(readLocalIds())),
    }}>
      {children}
    </WishlistContext.Provider>
  );
};
