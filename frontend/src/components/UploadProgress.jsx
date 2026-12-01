export default function UploadProgress({ progress }) {
  if (progress === null || progress === undefined) return null;
  return (
    <div className="upload-progress" role="status" aria-label="Upload progress">
      <span>{progress >= 100 ? 'Processing upload...' : `Uploading image... ${progress}%`}</span>
      <div className="upload-progress-bar"><i style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} /></div>
    </div>
  );
}
