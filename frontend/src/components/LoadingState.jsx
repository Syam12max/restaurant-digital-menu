export default function LoadingState({ message = 'Loading...' }) {
  return <div className="state-message"><span className="spinner" />{message}</div>;
}
