import { Bone } from '../../ui/bone.js'

export function FormBones({ loading }: { loading: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{loading}</span>
      <div className="phn-bones phn-form" aria-hidden="true">
        <Bone width="96px" height={14} />
        <Bone width="100%" height={48} />
        <Bone width="132px" height={14} />
        <Bone width="100%" height={104} />
        <Bone width="88px" height={14} />
        <Bone width="100%" height={48} />
      </div>
    </div>
  )
}
