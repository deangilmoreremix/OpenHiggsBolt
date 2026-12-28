'use client'

/**
 * 提交审核 / 发布至案例广场（原 useCreateFlowRouteAndSteps.handleSubmit 拆分）。
 */

import { message } from 'antd'
import { useCreationStore } from '~/stores/creation'
import {
userEpisodeList,
userEpisodeSubmitAudit,
userProjectPublish,
userProjectSubmitAudit
} from '~/utils/businessApi'
import { applyEpisodeRowToCreationStore } from '~/utils/hydrateCreationStoreFromProjectDetail'
import {
auditSubmitBlockedReason,
canSubmitAudit,
hasPendingReauditVideo,
isProjectPublicLockError,
needsSubmitAuditBeforePublish,
projectPublicLockUserHint
} from '~/utils/projectAudit'
import { fetchUserProjectDetailOnce } from '~/utils/userProjectDetailOnce'

export interface FlowSubmitDeps {
  getCanSubmit(): boolean
  navigateToWorks(): void
}

/**
 * 发布链路（严格顺序，任一步失败即终止）：
 * 1. 更新项目封面/描述（已在弹窗内完成，成功才会回调到这里）
 * 2. 提交审核 / 重新提交审核（按需）
 * 3. 发布
 * 不再调用合成完整视频 / 下载接口（仅「导出完整视频」可触发）
 */
export async function runFlowSubmit(
  deps: FlowSubmitDeps,
  opts?: {
    alsoPublish?: boolean
    /** 发布弹窗已确认的封面/描述；优先于 detail 回落 */
    coverUrl?: string
    projectDesc?: string
  }
): Promise<boolean> {
  const creationStore = useCreationStore.getState()
  const hasExportedVideo =
    creationStore.currentExportStatus === 2 ||
    Boolean(String(creationStore.currentFinalVideoUrl || '').trim()) ||
    Boolean(String(creationStore.currentPendingVideoUrl || '').trim())
  // 已成功导出成片后的「发布至案例广场」：不因本地步骤表单未回填而拦截
  if (!deps.getCanSubmit() && !(opts?.alsoPublish && hasExportedVideo)) {
    message.warning('Complete all steps before submitting for review')
    return false
  }
  const projectId = creationStore.currentProjectId
  if (!projectId || projectId <= 0) {
    message.error('Missing project info, cannot submit for review')
    return false
  }
  const projectType = creationStore.currentProjectType ?? 'movie'
  try {
    const projectDetail = await fetchUserProjectDetailOnce(projectId)
    const resolvePublishBody = () => {
      const coverUrl = String(opts?.coverUrl || projectDetail.coverUrl || '').trim()
      const projectDesc = String(opts?.projectDesc || projectDetail.projectDesc || '').trim()
      if (!coverUrl) {
        message.warning('Upload a cover image')
        return null
      }
      if (!projectDesc) {
        message.warning('Enter a description')
        return null
      }
      return { id: projectId, coverUrl, projectDesc }
    }
    if (projectType === 'series') {
      const episodeId = creationStore.currentEpisodeId
      if (episodeId == null || episodeId <= 0) {
        message.error('Choose an episode to submit')
        return false
      }
      const episodes = await userEpisodeList({ projectId })
      const episode = episodes.find((row) => row.id === episodeId)
      if (!episode) {
        message.error('Episode not found, refresh and retry')
        return false
      }
      applyEpisodeRowToCreationStore(useCreationStore.getState(), episode)

      if (episode.status === 3) {
        message.warning('Work under review, please wait')
        return false
      }

      // 发布链路：仅成片变更（待审新片）或未过审时才提审
      const shouldAudit = needsSubmitAuditBeforePublish(episode)
      if (opts?.alsoPublish) {
        const publishBody = resolvePublishBody()
        if (!publishBody) return false
        if (shouldAudit) {
          await userEpisodeSubmitAudit({ id: episodeId })
        }
        try {
          await userProjectPublish(publishBody)
          message.success(
            shouldAudit
              ? hasPendingReauditVideo(episode)
                ? 'Resubmitted and published; appears in showcase after approval'
                : 'Submitted and published; appears in showcase after approval'
              : 'Work published to showcase'
          )
        } catch (publishErr: unknown) {
          if (shouldAudit) {
            message.success('Submitted; appears in showcase after approval')
          } else {
            throw publishErr
          }
        }
        // 发布至案例广场成功后停留在成品预览，不跳转「我的作品」
        return true
      }

      const blocked = auditSubmitBlockedReason(episode)
      if (blocked) {
        message.warning(blocked)
        return false
      }
      await userEpisodeSubmitAudit({ id: episodeId })
      message.success(hasPendingReauditVideo(episode) ? 'New cut resubmitted' : 'Episode submitted for review')
    } else {
      useCreationStore.getState().setCurrentMediaContext({
        projectStatus: projectDetail.status ?? null,
        projectIsPublic: projectDetail.isPublic ?? null,
        episodeStatus: projectDetail.status ?? null,
        episodeEditorId: projectDetail.episodeEditorId ?? null,
        finalVideoUrl: projectDetail.finalVideoUrl ?? null,
        pendingVideoUrl: projectDetail.pendingVideoUrl ?? null,
        exportStatus: projectDetail.exportStatus ?? null
      })

      if (projectDetail.status === 3) {
        message.warning('Work under review, please wait')
        return false
      }

      const shouldAudit = needsSubmitAuditBeforePublish(projectDetail)
      if (opts?.alsoPublish) {
        const publishBody = resolvePublishBody()
        if (!publishBody) return false
        if (shouldAudit) {
          await userProjectSubmitAudit({ id: projectId })
        }
        try {
          await userProjectPublish(publishBody)
          message.success(
            shouldAudit
              ? hasPendingReauditVideo(projectDetail)
                ? 'Resubmitted and published; appears in showcase after approval'
                : 'Submitted and published; appears in showcase after approval'
              : 'Work published to showcase'
          )
        } catch (publishErr: unknown) {
          if (shouldAudit) {
            message.success('Submitted; appears in showcase after approval')
          } else {
            throw publishErr
          }
        }
        // 发布至案例广场成功后停留在成品预览，不跳转「我的作品」
        return true
      }

      const blocked = auditSubmitBlockedReason(projectDetail)
      if (blocked) {
        message.warning(blocked)
        return false
      }
      if (!canSubmitAudit(projectDetail)) {
        message.warning('Can\'t submit for review in this state')
        return false
      }
      await userProjectSubmitAudit({ id: projectId })
      message.success(
        hasPendingReauditVideo(projectDetail) ? 'New cut resubmitted' : 'Project submitted for review'
      )
    }
    deps.navigateToWorks()
    return true
  } catch (e: unknown) {
    if (isProjectPublicLockError(e)) {
      message.error(projectPublicLockUserHint())
      return false
    }
    const err = e as { msg?: string; message?: string }
    message.error(err?.msg || err?.message || (opts?.alsoPublish ? 'Publish failed' : 'Failed to submit for review'))
    return false
  }
}
