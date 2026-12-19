import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Loader2, MessageSquarePlus, Star } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Feedback, Order } from '../types';

interface ReviewsViewProps {
  user: User | null;
  feedbacks: Feedback[];
  userOrders: Order[];
  loading: boolean;
  onSignIn: () => Promise<void>;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  user,
  feedbacks,
  userOrders,
  loading,
  onSignIn,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const avgRating = useMemo(() => {
    if (feedbacks.length === 0) return null;
    const total = feedbacks.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    return (total / feedbacks.length).toFixed(1);
  }, [feedbacks]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittedNotice(false);

    if (!user) {
      setErrorMsg('Please sign in with Google to leave a review.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setErrorMsg('Please select a rating from 1 to 5 stars.');
      return;
    }
    if (comment.trim().length < 3) {
      setErrorMsg('Please share a few words about your chaat.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'feedbacks'), {
        userId: user.uid,
        customerName: (user.displayName || 'Delhi Chaat Guest').slice(0, 120),
        customerEmail: (user.email || '').slice(0, 160),
        rating,
        comment: comment.trim().slice(0, 600),
        orderId: selectedOrderId || '',
        createdAt: serverTimestamp(),
      });
      setComment('');
      setRating(5);
      setSelectedOrderId('');
      setSubmittedNotice(true);
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
        handleFirestoreError(error, OperationType.CREATE, 'feedbacks');
      }
      setErrorMsg('Could not submit review right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="reviews-heading" className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="reviews-heading" className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            Customer Reviews
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Verified ratings from Delhi Chaat customers.
          </p>
        </div>

        {avgRating && (
          <div className="flex items-center gap-2 text-sm text-stone-800">
            <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
            <span className="font-mono text-lg font-semibold tabular-nums">{avgRating}</span>
            <span className="text-stone-500">/ 5</span>
            <span aria-hidden="true" className="text-stone-400">·</span>
            <span className="text-stone-600">{feedbacks.length} reviews</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Submit Review Form */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-red-800" />
            <h3 className="text-base font-semibold text-stone-900">Rate Your Experience</h3>
          </div>

          {!user ? (
            <div className="space-y-3">
              <p className="text-sm text-stone-600">
                Sign in with Google to submit a 1–5 star review.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="min-h-[44px] w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
              >
                Sign in with Google
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-stone-700 mb-1.5">
                  Star Rating
                </span>
                <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                      aria-checked={rating === star}
                      role="radio"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl hover:bg-amber-50 transition-colors"
                    >
                      <Star
                        className={`h-7 w-7 ${
                          star <= rating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {userOrders.length > 0 && (
                <div>
                  <label htmlFor="review-order-select" className="block text-xs font-medium text-stone-700 mb-1">
                    Link an Order (optional)
                  </label>
                  <select
                    id="review-order-select"
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                  >
                    <option value="">General storefront review</option>
                    {userOrders.slice(0, 10).map((ord) => (
                      <option key={ord.id} value={ord.id}>
                        Order #{ord.id.slice(-6).toUpperCase()} ({ord.items.map((i) => i.name).join(', ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="review-comment" className="block text-xs font-medium text-stone-700 mb-1">
                  Your Review
                </label>
                <textarea
                  id="review-comment"
                  required
                  rows={3}
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How were the chutneys, crispiness, and delivery?"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-red-800 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}

              {submittedNotice && (
                <p role="status" className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  Thank you! Your review is live.
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl bg-red-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Submitting...' : 'Submit Review'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Reviews List */}
        <div className="lg:col-span-7 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 rounded-2xl border border-stone-200 bg-white animate-pulse" />
              ))}
            </div>
          ) : feedbacks.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
              <p className="text-sm text-stone-600">No reviews yet. Be the first to review Delhi Chaat.</p>
            </div>
          ) : (
            feedbacks.map((fb) => (
              <article
                key={fb.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-stone-900">{fb.customerName}</h4>
                    <p className="text-xs text-stone-500">
                      {new Date(fb.createdAtMs).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5" aria-label={`${fb.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <= fb.rating ? 'fill-amber-500 text-amber-500' : 'text-stone-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-stone-700 leading-relaxed">{fb.comment}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
